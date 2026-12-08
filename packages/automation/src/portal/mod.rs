//! The desktop's portal: `org.freedesktop.portal.Desktop` on a launch's
//! session bus (bus.rs), as xdg-desktop-portal is on a desktop's, answered by
//! the automation tool on a thread of its own, with an interface per file: the
//! Notification portal (notification.rs), the `FileChooser` portal
//! (`file_chooser.rs`), the Inhibit portal, with the session it ends
//! (session.rs), the Settings portal, with GNOME's settings (settings.rs,
//! schemas.rs), the `MemoryMonitor` portal, which passes low-memory-monitor's
//! warnings on, and what else GTK asks of every portal (desktop.rs). What
//! the automation tool asks of it, to read what the app shows or to answer it, comes
//! back to the automation tool's request that asked, on a channel of its own.
//!
//! The interfaces handle calls one at a time, in the order they come, so a
//! read is exact: it pings the app's connections, whose answers come after
//! what the app sent before, then calls the portal itself, whose call comes
//! after those, and reads once that is handled.

mod desktop;
mod file_chooser;
mod notification;
mod schemas;
mod session;
mod settings;

use std::collections::HashMap;
use std::sync::{Arc, OnceLock, mpsc};
use std::thread;
use std::time::Duration;

use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_channel::oneshot;
use futures_util::StreamExt;
use zbus::names::WellKnownName;
use zbus::wire::Variant;
use zbus::{Connection, MatchRule, MessageStream, OwnedVariant, interface};
use zbus::{ObjectPath, OwnedObjectPath};

use crate::bus::{bus_call, ping_app};
use crate::protocol::{FileChooserInfo, MemoryWarningLevel, NotificationInfo, Settings};
use file_chooser::{Dialogs, FileChooser};
use notification::{List, Notification};

/// Where the portal's interfaces are.
const PATH: &str = "/org/freedesktop/portal/desktop";
/// Where the portal's own barrier is (`Barrier`).
const BARRIER_PATH: &str = "/org/rngtk/Automation/Portal";
const BARRIER_INTERFACE: &str = "org.rngtk.Automation.Portal";
/// How long the app may take to answer, as an action's handler runs.
const CALL_TIMEOUT: Duration = Duration::from_secs(5);
/// How long the app may take to open a file dialog an action answers.
const DIALOG_TIMEOUT: Duration = Duration::from_secs(5);

/// The errors the portal answers with, as xdg-desktop-portal's.
#[derive(Debug, zbus::DBusError)]
#[zbus(prefix = "org.freedesktop.portal.Error")]
pub enum PortalError {
    #[zbus(error)]
    ZBus(zbus::Error),
    InvalidArgument(String),
    NotAllowed(String),
    NotFound(String),
}

/// What the app shows on the desktop: its notifications, and the file
/// dialog it opened last, if any.
#[derive(Debug, Default, PartialEq)]
pub struct Shown {
    pub notifications: Vec<NotificationInfo>,
    pub file_chooser: Option<FileChooserInfo>,
}

/// The answer to what the automation tool asked the portal: what was asked for, or
/// why it couldn't be, the portal's failure included. Canceled, the portal
/// has gone, and `Portal::failure` says why.
pub type Answer<T> = oneshot::Receiver<Result<T, String>>;

/// How a request answers.
type Reply<T> = oneshot::Sender<Result<T, String>>;

enum Request {
    /// Reads what the app process `pid` started shows.
    Read { pid: u32, reply: Reply<Shown> },
    /// Presses a notification, or its button.
    Press {
        id: String,
        button: Option<String>,
        reply: Reply<()>,
    },
    /// Answers the file dialog the app process `pid` started opened last,
    /// with the files at `uris`, or cancels it without.
    Answer {
        pid: u32,
        uris: Option<Vec<String>>,
        reply: Reply<()>,
    },
    /// Ends the session, as at logout, waiting `timeout` at most for the app
    /// to let it end.
    EndSession { timeout: Duration },
    /// Activates the app with the ID `app_id`, once it owns it on the bus,
    /// or opens `uris` with it.
    Activate {
        app_id: String,
        uris: Vec<String>,
        reply: Reply<()>,
    },
    /// Opens `uris` with the app process `pid` started.
    Open {
        pid: u32,
        uris: Vec<String>,
        reply: Reply<()>,
    },
    /// Activates the action `name` of the app process `pid` started.
    ActivateAction {
        pid: u32,
        name: String,
        reply: Reply<()>,
    },
    /// Changes the desktop's settings, for what the app process `pid`
    /// started.
    ChangeSettings {
        pid: u32,
        settings: Settings,
        reply: Reply<()>,
    },
    /// Passes low-memory-monitor's warning at `level` on, for what the app
    /// process `pid` started.
    LowMemoryWarning {
        pid: u32,
        level: MemoryWarningLevel,
        reply: Reply<()>,
    },
}

/// The portal on a launch's session bus, and the thread that answers it.
/// Dropped, it stops the thread.
pub struct Portal {
    requests: UnboundedSender<Request>,
    /// Why the portal has gone, once it has, said before it goes.
    failure: Arc<OnceLock<String>>,
}

impl Portal {
    /// Answers the portal on the bus at `address`, with GNOME's settings
    /// and `settings` over them, on a thread of its own, and returns once it
    /// owns the portal's name.
    ///
    /// # Errors
    ///
    /// If the thread can't start, or connect to the bus.
    pub fn start(address: &str, settings: Settings) -> Result<Self, String> {
        let (requests, mut requested) = unbounded();
        let (connected, has_connected) = mpsc::sync_channel(1);
        let address = address.to_owned();
        let failure = Arc::new(OnceLock::new());
        let failed = Arc::clone(&failure);
        thread::Builder::new()
            .name("portal".to_owned())
            .spawn(move || {
                zbus::block_on(async {
                    let state = State {
                        list: List::default(),
                        dialogs: Dialogs::default(),
                        session: session::Session::default(),
                        settings: settings::Values::new(&settings),
                    };
                    match connect(&address, &state).await {
                        Ok(connection) => {
                            let _ = connected.send(Ok(()));
                            if let Err(error) =
                                serve(&connection, &state, &mut requested, &failed).await
                            {
                                // Said before the requests waiting go.
                                let _ = failed.set(error);
                            }
                        }
                        Err(error) => {
                            let _ = connected.send(Err(error));
                        }
                    }
                });
            })
            .map_err(|error| format!("the portal's thread could not start: {error}"))?;
        has_connected
            .recv()
            .map_err(|_| "the portal's thread has ended".to_owned())??;
        Ok(Self { requests, failure })
    }

    /// Why the portal has gone, if it said.
    pub fn failure(&self) -> Option<String> {
        self.failure.get().cloned()
    }

    /// What the app process `pid` started shows, once the portal has handled
    /// what it sent before.
    pub fn read(&self, pid: u32) -> Answer<Shown> {
        self.ask(|reply| Request::Read { pid, reply })
    }

    /// Presses the notification `id`, or its button labeled `button`.
    pub fn press(&self, id: String, button: Option<String>) -> Answer<()> {
        self.ask(|reply| Request::Press { id, button, reply })
    }

    /// Answers the file dialog the app process `pid` started opened last,
    /// once it has one, with the files at `uris`, or cancels it without.
    pub fn answer_file_chooser(&self, pid: u32, uris: Option<Vec<String>>) -> Answer<()> {
        self.ask(|reply| Request::Answer { pid, uris, reply })
    }

    /// Ends the session, as at logout, which GTK quits the app at, once it
    /// lets the session end, in `timeout` at most. Returns false if the
    /// thread has ended.
    pub fn end_session(&self, timeout: Duration) -> bool {
        self.requests
            .unbounded_send(Request::EndSession { timeout })
            .is_ok()
    }

    /// Activates the app with the ID `app_id`, as the desktop starts an app
    /// with `DBusActivatable` that runs as its D-Bus service: once the app
    /// owns its ID on the bus, it calls its `org.freedesktop.Application`'s
    /// `Activate`, or `Open` with `uris` if there are any, as when a person
    /// opens files with it, answered once the app has the call. It waits for
    /// the app for as long as the portal runs.
    pub fn activate(&self, app_id: String, uris: Vec<String>) -> Answer<()> {
        self.ask(|reply| Request::Activate {
            app_id,
            uris,
            reply,
        })
    }

    /// Opens `uris` with the app process `pid` started, as a person opens
    /// files with a running app: calls `Open` on the
    /// `org.freedesktop.Application` of the ID it owns on the bus, answered
    /// once the app has the call.
    pub fn open(&self, pid: u32, uris: Vec<String>) -> Answer<()> {
        self.ask(|reply| Request::Open { pid, uris, reply })
    }

    /// Activates the action `name` of the app process `pid` started, as
    /// GNOME Shell's "New Window" does: calls `ActivateAction` on the
    /// `org.freedesktop.Application` of the ID it owns on the bus, answered
    /// once the app has the call.
    pub fn activate_action(&self, pid: u32, name: String) -> Answer<()> {
        self.ask(|reply| Request::ActivateAction { pid, name, reply })
    }

    /// Changes the settings `settings` gives, as a person does in GNOME's
    /// Settings, answered once the app process `pid` started has them.
    pub fn change_settings(&self, pid: u32, settings: Settings) -> Answer<()> {
        self.ask(|reply| Request::ChangeSettings {
            pid,
            settings,
            reply,
        })
    }

    /// Passes low-memory-monitor's warning that memory is low at `level`
    /// on, as the `MemoryMonitor` portal does, answered once the app process
    /// `pid` started has it.
    pub fn pass_on_low_memory_warning(&self, pid: u32, level: MemoryWarningLevel) -> Answer<()> {
        self.ask(|reply| Request::LowMemoryWarning { pid, level, reply })
    }

    /// Sends the thread `request`, with how it answers. If the thread has
    /// ended, the request goes, and the answer is canceled.
    fn ask<T>(&self, request: impl FnOnce(Reply<T>) -> Request) -> Answer<T> {
        let (reply, answer) = oneshot::channel();
        let _ = self.requests.unbounded_send(request(reply));
        answer
    }
}

/// What the portal's interfaces keep: the notifications shown, the dialogs
/// open, the session, and the settings.
#[derive(Clone)]
struct State {
    list: List,
    dialogs: Dialogs,
    session: session::Session,
    settings: settings::Values,
}

/// Connects to the bus at `address`, answering the portal's interfaces with
/// `state`, under the portal's name.
async fn connect(address: &str, state: &State) -> Result<Connection, String> {
    zbus::connection::Builder::address(address)
        .method_timeout(CALL_TIMEOUT)
        .serve_at(
            PATH,
            Notification {
                list: state.list.clone(),
            },
        )
        .serve_at(
            PATH,
            FileChooser {
                dialogs: state.dialogs.clone(),
            },
        )
        .serve_at(
            PATH,
            settings::Settings {
                values: state.settings.clone(),
            },
        )
        .serve_at(
            PATH,
            session::Inhibit {
                session: state.session.clone(),
            },
        )
        .serve_at(PATH, desktop::MemoryMonitor)
        .serve_at(PATH, desktop::OpenUri)
        .serve_at(PATH, desktop::ProxyResolver)
        .serve_at(PATH, desktop::Registry)
        .serve_at(BARRIER_PATH, Barrier)
        .name("org.freedesktop.portal.Desktop")
        .build()
        .await
        .map_err(|error| failed(&error))
}

/// What the portal calls itself, so that what came before the call is
/// handled once it is answered.
struct Barrier;

#[allow(clippy::unused_self)]
#[interface(name = "org.rngtk.Automation.Portal", spawn = false)]
impl Barrier {
    fn pass(&self) {}
}

/// Answers the automation tool's requests, one at a time, until the launch ends,
/// or the portal fails, which it says, to `failure` and to the request it
/// failed for, before it ends.
async fn serve(
    connection: &Connection,
    state: &State,
    requests: &mut UnboundedReceiver<Request>,
    failure: &OnceLock<String>,
) -> Result<(), String> {
    while let Some(request) = requests.next().await {
        match request {
            Request::Read { pid, reply } => {
                let shown = async {
                    handle_pending(connection, pid).await?;
                    Ok(Ok(Shown {
                        notifications: state.list.infos(),
                        file_chooser: state
                            .dialogs
                            .lock()
                            .open
                            .last()
                            .map(|open| open.info.clone()),
                    }))
                };
                respond(reply, shown.await, failure)?;
            }
            Request::Press { id, button, reply } => {
                let _ = reply.send(press(connection, &state.list, &id, button).await);
            }
            Request::EndSession { timeout } => {
                session::end(connection, &state.session, timeout)
                    .await
                    .map_err(|error| failed(&error))?;
            }
            Request::Activate {
                app_id,
                uris,
                reply,
            } => {
                respond(reply, activate(connection, &app_id, uris).await, failure)?;
            }
            Request::Open { pid, uris, reply } => {
                let opened = async {
                    match application_id(connection, pid).await? {
                        Some(app_id) => call_application(connection, &app_id, uris).await,
                        None => Ok(Err(no_application_id("open files with it"))),
                    }
                };
                respond(reply, opened.await, failure)?;
            }
            Request::ActivateAction { pid, name, reply } => {
                let activated = async {
                    match application_id(connection, pid).await? {
                        Some(app_id) => activate_action(connection, &app_id, &name).await,
                        None => Ok(Err(no_application_id("activate its actions"))),
                    }
                };
                respond(reply, activated.await, failure)?;
            }
            Request::ChangeSettings {
                pid,
                settings,
                reply,
            } => {
                let changed = async {
                    settings::change(connection, &state.settings, &settings).await?;
                    // The app has the changes once its connections answer
                    // after them.
                    handle_pending(connection, pid).await?;
                    Ok(Ok(()))
                };
                respond(reply, changed.await, failure)?;
            }
            Request::LowMemoryWarning { pid, level, reply } => {
                let passed_on = async {
                    desktop::warn_low_memory(connection, level).await?;
                    handle_pending(connection, pid).await?;
                    Ok(Ok(()))
                };
                respond(reply, passed_on.await, failure)?;
            }
            Request::Answer { pid, uris, reply } => {
                let answered = async {
                    handle_pending(connection, pid).await?;
                    Ok(if state.dialogs.wait_open(DIALOG_TIMEOUT).await {
                        file_chooser::answer(connection, &state.dialogs, uris).await
                    } else {
                        Err(format!(
                            "the app opened no file dialog in {} seconds",
                            DIALOG_TIMEOUT.as_secs()
                        ))
                    })
                };
                respond(reply, answered.await, failure)?;
            }
        }
    }
    Ok(())
}

/// Why the portal failed.
fn failed(error: &zbus::Error) -> String {
    format!("the desktop's portal failed: {error}")
}

/// Answers `reply` with what was asked, or why it couldn't be; or, if the
/// portal failed, says why, to `failure` and to `reply`, and ends it.
fn respond<T>(
    reply: Reply<T>,
    answer: zbus::Result<Result<T, String>>,
    failure: &OnceLock<String>,
) -> Result<(), String> {
    match answer {
        Ok(answer) => {
            let _ = reply.send(answer);
            Ok(())
        }
        Err(error) => {
            let why = failed(&error);
            let _ = failure.set(why.clone());
            let _ = reply.send(Err(why.clone()));
            Err(why)
        }
    }
}

/// Returns once the portal has handled what the app process `pid` started
/// sent it before now: pings its connections, then passes the barrier.
async fn handle_pending(connection: &Connection, pid: u32) -> zbus::Result<()> {
    ping_app(connection, pid).await?;
    let own = connection
        .unique_name()
        .map(ToString::to_string)
        .unwrap_or_default();
    connection
        .call_method(
            Some(own.as_str()),
            BARRIER_PATH,
            Some(BARRIER_INTERFACE),
            "Pass",
            &(),
        )
        .await?;
    Ok(())
}

/// Presses the notification `id`, or its button labeled `button`, as the
/// desktop does: withdraws it, and activates its action.
async fn press(
    connection: &Connection,
    list: &List,
    id: &str,
    button: Option<String>,
) -> Result<(), String> {
    let (sender, app_id, action) = {
        let mut shown = list.lock();
        let Some(index) = shown.iter().position(|each| each.info.id == id) else {
            return Err(format!("the app shows no notification \"{id}\""));
        };
        let each = &shown[index];
        let action = match &button {
            None => each
                .info
                .default_action
                .as_ref()
                .map(|action| (action.name.clone(), each.default_target.clone())),
            Some(label) => {
                let Some(position) = each.info.buttons.iter().position(|b| &b.label == label)
                else {
                    let labels: Vec<String> = each
                        .info
                        .buttons
                        .iter()
                        .map(|b| format!("\"{}\"", b.label))
                        .collect();
                    return Err(if labels.is_empty() {
                        format!("the notification \"{id}\" has no buttons")
                    } else {
                        format!(
                            "the notification \"{id}\" has no button \"{label}\": its buttons are {}",
                            labels.join(", ")
                        )
                    });
                };
                Some((
                    each.info.buttons[position].action.name.clone(),
                    each.button_targets[position].clone(),
                ))
            }
        };
        let each = shown.remove(index);
        (each.sender, each.app_id, action)
    };
    let failed =
        |error: zbus::Error| format!("the app did not take the notification's action: {error}");
    let platform_data: HashMap<&str, Variant<'_>> = HashMap::new();
    let path = application_path(&app_id);
    match action {
        // Activates the app, as the desktop does for a notification with no
        // default action.
        None => connection
            .call_method(
                Some(app_id.as_str()),
                path.as_str(),
                Some("org.freedesktop.Application"),
                "Activate",
                &(platform_data,),
            )
            .await
            .map(drop)
            .map_err(failed),
        Some((name, target)) => match name.strip_prefix("app.") {
            Some(action) => connection
                .call_method(
                    Some(app_id.as_str()),
                    path.as_str(),
                    Some("org.freedesktop.Application"),
                    "ActivateAction",
                    &(
                        action,
                        target.into_iter().collect::<Vec<OwnedVariant>>(),
                        platform_data,
                    ),
                )
                .await
                .map(drop)
                .map_err(failed),
            None => connection
                .emit_signal(
                    Some(sender.as_str()),
                    PATH,
                    "org.freedesktop.portal.Notification",
                    "ActionInvoked",
                    &(
                        id,
                        name.as_str(),
                        target.into_iter().collect::<Vec<OwnedVariant>>(),
                    ),
                )
                .await
                .map_err(failed),
        },
    }
}

/// Activates the app with the ID `app_id` once it owns the ID on the bus, as
/// the desktop does an app with `DBusActivatable`.
async fn activate(
    connection: &Connection,
    app_id: &str,
    uris: Vec<String>,
) -> zbus::Result<Result<(), String>> {
    if WellKnownName::try_from(app_id).is_err() {
        return Ok(Err(format!("\"{app_id}\" is no application ID")));
    }
    // Listened for before it is asked, so no change goes unheard.
    let mut owners = MessageStream::for_match_rule(
        MatchRule::builder()
            .msg_type(zbus::message::Type::Signal)
            .sender("org.freedesktop.DBus")
            .interface("org.freedesktop.DBus")
            .member("NameOwnerChanged")
            .arg(0, app_id)
            .build()?,
        connection,
        None,
    )
    .await?;
    if !bus_call::<bool>(connection, "NameHasOwner", &(app_id,)).await? {
        while let Some(change) = owners.next().await {
            let (_, _, new_owner): (String, String, String) = change?.body().deserialize()?;
            if !new_owner.is_empty() {
                break;
            }
        }
    }
    call_application(connection, app_id, uris).await
}

/// Calls the `org.freedesktop.Application` of the app with the ID `app_id`:
/// `Activate`, or `Open` with `uris` if there are any.
async fn call_application(
    connection: &Connection,
    app_id: &str,
    uris: Vec<String>,
) -> zbus::Result<Result<(), String>> {
    let platform_data: HashMap<&str, Variant<'_>> = HashMap::new();
    let path = application_path(app_id);
    let call = if uris.is_empty() {
        connection
            .call_method(
                Some(app_id),
                path.as_str(),
                Some("org.freedesktop.Application"),
                "Activate",
                &(platform_data,),
            )
            .await
    } else {
        connection
            .call_method(
                Some(app_id),
                path.as_str(),
                Some("org.freedesktop.Application"),
                "Open",
                &(uris, platform_data),
            )
            .await
    };
    Ok(call
        .map(drop)
        .map_err(|error| format!("the app did not take its activation: {error}")))
}

/// Calls `ActivateAction` on the `org.freedesktop.Application` of the app
/// with the ID `app_id`, for its action `name`, which takes no parameter.
async fn activate_action(
    connection: &Connection,
    app_id: &str,
    name: &str,
) -> zbus::Result<Result<(), String>> {
    let platform_data: HashMap<&str, Variant<'_>> = HashMap::new();
    let call = connection
        .call_method(
            Some(app_id),
            application_path(app_id).as_str(),
            Some("org.freedesktop.Application"),
            "ActivateAction",
            &(name, Vec::<OwnedVariant>::new(), platform_data),
        )
        .await;
    Ok(call
        .map(drop)
        .map_err(|error| format!("the app did not take its action {name}: {error}")))
}

/// Why the desktop can't do `what` for an app that owns no application ID.
fn no_application_id(what: &str) -> String {
    format!(
        "the app owns no application ID on the bus, as a GApplication with one does, so the \
         desktop can't {what}"
    )
}

/// The application ID the app process `pid` started owns on the bus, as a
/// `GApplication` owns its ID, if any.
async fn application_id(connection: &Connection, pid: u32) -> zbus::Result<Option<String>> {
    let names: Vec<String> = bus_call(connection, "ListNames", &()).await?;
    let own = connection.unique_name().map(ToString::to_string);
    for name in names.into_iter().filter(|name| !name.starts_with(':')) {
        // The portal's own names are none of the app's.
        let owner: Option<String> = bus_call(connection, "GetNameOwner", &name).await.ok();
        if owner.is_none() || owner == own {
            continue;
        }
        let owner_pid: Result<u32, _> =
            bus_call(connection, "GetConnectionUnixProcessID", &name).await;
        if owner_pid.is_ok_and(|owner_pid| owner_pid == pid) {
            return Ok(Some(name));
        }
    }
    Ok(None)
}

/// The path of the Request a call from `sender` with `token` answers on, as
/// the portal's documentation makes it.
fn handle_path(sender: &str, token: &str) -> Result<OwnedObjectPath, String> {
    let sender = sender.trim_start_matches(':').replace('.', "_");
    ObjectPath::try_from(format!(
        "/org/freedesktop/portal/desktop/request/{sender}/{token}"
    ))
    .map(OwnedObjectPath::from)
    .map_err(|_| format!("\"{token}\" is no handle_token: it is letters, digits and _"))
}

/// The object path a `GApplication` with the ID `app_id` exports itself at.
fn application_path(app_id: &str) -> String {
    format!("/{}", app_id.replace('.', "/").replace('-', "_"))
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use zbus::wire::Variant;

    use super::*;
    use crate::bus::Bus;

    const APP_ID: &str = "dev.rngtk.PortalTest";

    /// The actions the app was asked to activate: each one's name, and its
    /// parameter, in text, or `Activate` for the app itself.
    type Activated = std::sync::Arc<Mutex<Vec<(String, Vec<String>)>>>;

    /// The app's `org.freedesktop.Application`, which records the actions
    /// it is asked to activate.
    struct Application {
        activated: Activated,
    }

    #[allow(clippy::unused_self, clippy::needless_pass_by_value)]
    #[interface(name = "org.freedesktop.Application")]
    impl Application {
        fn activate(&self, platform_data: HashMap<String, OwnedVariant>) {
            assert!(platform_data.is_empty());
            self.activated
                .lock()
                .unwrap()
                .push(("Activate".to_owned(), vec![]));
        }

        fn open(&self, uris: Vec<String>, platform_data: HashMap<String, OwnedVariant>) {
            assert!(platform_data.is_empty());
            self.activated
                .lock()
                .unwrap()
                .push(("Open".to_owned(), uris));
        }

        fn activate_action(
            &self,
            name: String,
            parameter: Vec<OwnedVariant>,
            platform_data: HashMap<String, OwnedVariant>,
        ) {
            assert!(platform_data.is_empty());
            let parameter = parameter.iter().map(|each| (**each).to_string()).collect();
            self.activated.lock().unwrap().push((name, parameter));
        }
    }

    /// A launch's session bus with the portal on it, and an app that owns
    /// `APP_ID`, as a `GApplication` does.
    struct Desktop {
        bus: Bus,
        dir: std::path::PathBuf,
        portal: Portal,
        app: Connection,
        activated: Activated,
    }

    impl Drop for Desktop {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    impl Desktop {
        fn new(name: &str) -> Self {
            let dir =
                std::env::temp_dir().join(format!("rngtk-portal-{name}-{}", std::process::id()));
            std::fs::create_dir_all(&dir).unwrap();
            let bus = Bus::session(&dir, true).unwrap();
            let portal = Portal::start(bus.address(), Settings::default()).unwrap();
            let activated = std::sync::Arc::default();
            let app = zbus::block_on(
                zbus::connection::Builder::address(bus.address())
                    .serve_at(
                        application_path(APP_ID),
                        Application {
                            activated: std::sync::Arc::clone(&activated),
                        },
                    )
                    .name(APP_ID)
                    .build(),
            )
            .unwrap();
            Self {
                bus,
                dir,
                portal,
                app,
                activated,
            }
        }

        fn call(
            &self,
            method: &str,
            body: &(impl serde::Serialize + zbus::wire::DynamicType),
        ) -> zbus::Result<()> {
            call(&self.app, method, body)
        }

        fn add(&self, id: &str, notification: &HashMap<&str, Variant<'_>>) -> zbus::Result<()> {
            self.call("AddNotification", &(id, notification))
        }

        fn read(&self) -> Vec<NotificationInfo> {
            self.shown().notifications
        }

        fn shown(&self) -> Shown {
            zbus::block_on(self.portal.read(std::process::id()))
                .unwrap()
                .unwrap()
        }

        fn press(&self, id: &str, button: Option<&str>) -> Result<(), String> {
            zbus::block_on(
                self.portal
                    .press(id.to_owned(), button.map(ToOwned::to_owned)),
            )
            .unwrap()
        }
    }

    impl Desktop {
        /// Opens a file dialog, as GTK does, and returns its Request's
        /// path, which the answer's signal comes on.
        fn open_file(&self, title: &str, options: &HashMap<&str, Variant<'_>>) -> OwnedObjectPath {
            zbus::block_on(self.app.call_method(
                Some("org.freedesktop.portal.Desktop"),
                PATH,
                Some("org.freedesktop.portal.FileChooser"),
                "OpenFile",
                &("", title, options),
            ))
            .unwrap()
            .body()
            .deserialize()
            .unwrap()
        }

        fn read_file_chooser(&self) -> Option<FileChooserInfo> {
            self.shown().file_chooser
        }

        fn answer(&self, uris: Option<Vec<String>>) -> Result<(), String> {
            zbus::block_on(self.portal.answer_file_chooser(std::process::id(), uris)).unwrap()
        }
    }

    fn call(
        connection: &Connection,
        method: &str,
        body: &(impl serde::Serialize + zbus::wire::DynamicType),
    ) -> zbus::Result<()> {
        zbus::block_on(connection.call_method(
            Some("org.freedesktop.portal.Desktop"),
            PATH,
            Some("org.freedesktop.portal.Notification"),
            method,
            body,
        ))
        .map(drop)
    }

    fn chat(title: &str) -> HashMap<&'static str, Variant<'static>> {
        let mut button = HashMap::new();
        button.insert("label", Variant::from("Mark as read"));
        button.insert("action", Variant::from("app.read"));
        button.insert("target", Variant::from("chat-42"));
        let mut notification = HashMap::new();
        notification.insert("title", Variant::from(title.to_owned()));
        notification.insert("default-action", Variant::from("app.open"));
        notification.insert("buttons", Variant::from(vec![button]));
        notification
    }

    fn error_name(result: zbus::Result<()>) -> String {
        match result {
            Err(zbus::Error::MethodError(name, _, _)) => name.to_string(),
            other => panic!("not a method error: {other:?}"),
        }
    }

    #[test]
    fn notifications_show_replace_and_go_in_order() {
        let desktop = Desktop::new("order");
        desktop.add("chat-42", &chat("Ada")).unwrap();
        desktop.add("chat-7", &chat("Grace")).unwrap();
        desktop.add("chat-42", &chat("Ada, again")).unwrap();
        let titles: Vec<String> = desktop.read().into_iter().map(|each| each.title).collect();
        assert_eq!(titles, ["Ada, again", "Grace"]);
        desktop.call("RemoveNotification", &("chat-42",)).unwrap();
        desktop.call("RemoveNotification", &("gone",)).unwrap();
        let ids: Vec<String> = desktop.read().into_iter().map(|each| each.id).collect();
        assert_eq!(ids, ["chat-7"]);
    }

    #[test]
    fn a_press_activates_the_app_s_action_and_withdraws_it() {
        let desktop = Desktop::new("press");
        desktop.add("chat-42", &chat("Ada")).unwrap();
        desktop.press("chat-42", Some("Mark as read")).unwrap();
        desktop.add("chat-7", &chat("Grace")).unwrap();
        desktop.press("chat-7", None).unwrap();
        assert_eq!(
            *desktop.activated.lock().unwrap(),
            [
                ("read".to_owned(), vec!["\"chat-42\"".to_owned()]),
                ("open".to_owned(), vec![]),
            ]
        );
        assert_eq!(desktop.read(), []);
    }

    #[test]
    fn an_app_is_activated_once_it_owns_its_id() {
        let dir =
            std::env::temp_dir().join(format!("rngtk-portal-activate-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let bus = Bus::session(&dir, true).unwrap();
        let portal = Portal::start(bus.address(), Settings::default()).unwrap();
        let answer = portal.activate(APP_ID.to_owned(), vec![]);
        // The app starts once it is asked for, as a D-Bus service does.
        let activated = Activated::default();
        let _app = zbus::block_on(
            zbus::connection::Builder::address(bus.address())
                .serve_at(
                    application_path(APP_ID),
                    Application {
                        activated: std::sync::Arc::clone(&activated),
                    },
                )
                .name(APP_ID)
                .build(),
        )
        .unwrap();
        assert_eq!(zbus::block_on(answer).unwrap(), Ok(()));
        assert_eq!(
            *activated.lock().unwrap(),
            [("Activate".to_owned(), vec![])]
        );
        let refused = zbus::block_on(portal.activate("no app".to_owned(), vec![])).unwrap();
        assert_eq!(refused, Err("\"no app\" is no application ID".to_owned()));
        drop(portal);
        drop(bus);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn files_open_with_the_app_that_owns_an_id() {
        let desktop = Desktop::new("open");
        let uris = vec![
            "file:///home/notes.txt".to_owned(),
            "myapp://notes/1".to_owned(),
        ];
        let opened = zbus::block_on(desktop.portal.open(std::process::id(), uris.clone()));
        assert_eq!(opened.unwrap(), Ok(()));
        assert_eq!(
            *desktop.activated.lock().unwrap(),
            [("Open".to_owned(), uris)]
        );
        let refused = zbus::block_on(desktop.portal.open(u32::MAX, vec![])).unwrap();
        assert!(
            refused
                .unwrap_err()
                .starts_with("the app owns no application ID")
        );
    }

    #[test]
    fn actions_activate_on_the_app_that_owns_an_id() {
        let desktop = Desktop::new("activate-action");
        let activated = zbus::block_on(
            desktop
                .portal
                .activate_action(std::process::id(), "new-window".to_owned()),
        );
        assert_eq!(activated.unwrap(), Ok(()));
        assert_eq!(
            *desktop.activated.lock().unwrap(),
            [("new-window".to_owned(), vec![])]
        );
    }

    #[test]
    fn pressing_what_isn_t_shown_says_what_is() {
        let desktop = Desktop::new("missing");
        assert_eq!(
            desktop.press("chat-42", None).unwrap_err(),
            "the app shows no notification \"chat-42\""
        );
        desktop.add("chat-42", &chat("Ada")).unwrap();
        assert!(
            desktop
                .press("chat-42", Some("Reply"))
                .unwrap_err()
                .ends_with("its buttons are \"Mark as read\"")
        );
        assert_eq!(desktop.read().len(), 1);
    }

    #[test]
    fn the_portal_refuses_what_it_can_t_show() {
        let desktop = Desktop::new("refuse");
        let mut untitled = chat("");
        untitled.remove("title");
        assert_eq!(
            error_name(desktop.add("chat-42", &untitled)),
            "org.freedesktop.portal.Error.InvalidArgument"
        );
        // A connection that owns no name is no app the desktop knows.
        let stranger =
            zbus::block_on(zbus::connection::Builder::address(desktop.bus.address()).build())
                .unwrap();
        assert_eq!(
            error_name(call(
                &stranger,
                "AddNotification",
                &("chat-42", chat("Ada"))
            )),
            "org.freedesktop.portal.Error.NotAllowed"
        );
        // It answers no ping, as a GDBus connection does, which a read
        // would wait for.
        drop(stranger);
        assert_eq!(desktop.read(), []);
    }

    #[test]
    fn a_file_dialog_is_read_and_answered_on_its_request() {
        let desktop = Desktop::new("file-chooser");
        let mut options = HashMap::new();
        options.insert("handle_token", Variant::from("gtk1"));
        options.insert("multiple", Variant::from(true));
        let handle = desktop.open_file("Open Notes", &options);
        let rule = zbus::MatchRule::builder()
            .msg_type(zbus::message::Type::Signal)
            .path(handle.clone())
            .member("Response")
            .build()
            .unwrap();
        let mut responses = zbus::block_on(zbus::MessageStream::for_match_rule(
            rule,
            &desktop.app,
            None,
        ))
        .unwrap();
        let dialog = desktop.read_file_chooser().unwrap();
        assert_eq!(dialog.title, "Open Notes");
        assert!(dialog.multiple);
        desktop
            .answer(Some(vec!["file:///a".to_owned(), "file:///b".to_owned()]))
            .unwrap();
        let response = zbus::block_on(responses.next()).unwrap().unwrap();
        let (code, results): (u32, HashMap<String, OwnedVariant>) =
            response.body().deserialize().unwrap();
        assert_eq!(code, 0);
        assert_eq!(
            Vec::<String>::try_from(results["uris"].clone()).unwrap(),
            ["file:///a", "file:///b"]
        );
        assert_eq!(desktop.read_file_chooser(), None);
        assert_eq!(
            desktop.answer(None).unwrap_err(),
            "the app opened no file dialog in 5 seconds"
        );
    }

    fn settings_call<R: serde::de::DeserializeOwned + zbus::wire::Type>(
        desktop: &Desktop,
        method: &str,
        body: &(impl serde::Serialize + zbus::wire::DynamicType),
    ) -> R {
        zbus::block_on(desktop.app.call_method(
            Some("org.freedesktop.portal.Desktop"),
            PATH,
            Some("org.freedesktop.portal.Settings"),
            method,
            body,
        ))
        .unwrap()
        .body()
        .deserialize()
        .unwrap()
    }

    #[test]
    fn gtk_and_libadwaita_read_gnome_s_settings_as_on_gnome() {
        let desktop = Desktop::new("settings");
        // What GTK reads as it starts.
        let all: HashMap<String, HashMap<String, OwnedVariant>> = settings_call(
            &desktop,
            "ReadAll",
            &(vec!["org.gnome.*", "org.freedesktop.appearance"],),
        );
        let font = String::try_from(all["org.gnome.desktop.interface"]["font-name"].clone());
        assert!(font.unwrap().starts_with("Adwaita Sans "));
        assert!(all.contains_key("org.gnome.desktop.peripherals.mouse"));
        assert_eq!(
            u32::try_from(all["org.freedesktop.appearance"]["color-scheme"].clone()).unwrap(),
            0
        );
        // What libadwaita reads, with the deprecated `Read`, whose value is
        // in a variant of its own.
        let scheme: OwnedVariant = settings_call(
            &desktop,
            "Read",
            &("org.freedesktop.appearance", "color-scheme"),
        );
        assert_eq!(
            scheme.to_string(),
            OwnedVariant::try_from(Variant::Variant(Box::new(Variant::from(0_u32))))
                .unwrap()
                .to_string()
        );
        let scheme: OwnedVariant = settings_call(
            &desktop,
            "ReadOne",
            &("org.freedesktop.appearance", "color-scheme"),
        );
        assert_eq!(u32::try_from(scheme).unwrap(), 0);
    }

    #[test]
    fn a_change_of_settings_comes_as_gnome_s_portal_sends_it() {
        let desktop = Desktop::new("change-settings");
        let rule = zbus::MatchRule::builder()
            .msg_type(zbus::message::Type::Signal)
            .interface("org.freedesktop.portal.Settings")
            .member("SettingChanged")
            .build()
            .unwrap();
        let mut signals = zbus::block_on(zbus::MessageStream::for_match_rule(
            rule,
            &desktop.app,
            None,
        ))
        .unwrap();
        let dark = Settings {
            color_scheme: Some(crate::protocol::ColorScheme::Dark),
            ..Settings::default()
        };
        assert_eq!(
            zbus::block_on(desktop.portal.change_settings(std::process::id(), dark)),
            Ok(Ok(()))
        );
        let mut changed = Vec::new();
        for _ in 0..2 {
            let signal = zbus::block_on(signals.next()).unwrap().unwrap();
            let (namespace, key, value): (String, String, OwnedVariant) =
                signal.body().deserialize().unwrap();
            changed.push(format!("{namespace} {key} {}", *value));
        }
        assert_eq!(
            changed,
            [
                "org.freedesktop.appearance color-scheme uint32 1",
                "org.gnome.desktop.interface color-scheme \"prefer-dark\"",
            ]
        );
    }

    #[test]
    fn gtk_finds_the_portals_it_asks_every_desktop_for() {
        let desktop = Desktop::new("desktop");
        let proxies: Vec<String> = zbus::block_on(desktop.app.call_method(
            Some("org.freedesktop.portal.Desktop"),
            PATH,
            Some("org.freedesktop.portal.ProxyResolver"),
            "Lookup",
            &("http://localhost:8081/index.bundle",),
        ))
        .unwrap()
        .body()
        .deserialize()
        .unwrap();
        assert_eq!(proxies, ["direct://"]);
        // GTK uses each portal that says its version, as `version`.
        for interface in [
            "org.freedesktop.portal.FileChooser",
            "org.freedesktop.portal.Inhibit",
            "org.freedesktop.portal.Notification",
            "org.freedesktop.portal.OpenURI",
            "org.freedesktop.portal.ProxyResolver",
            "org.freedesktop.portal.Settings",
            "org.freedesktop.host.portal.Registry",
        ] {
            let version: OwnedVariant = zbus::block_on(desktop.app.call_method(
                Some("org.freedesktop.portal.Desktop"),
                PATH,
                Some("org.freedesktop.DBus.Properties"),
                "Get",
                &(interface, "version"),
            ))
            .unwrap()
            .body()
            .deserialize()
            .unwrap();
            assert!(u32::try_from(version).unwrap() > 0, "{interface}");
        }
    }
}
