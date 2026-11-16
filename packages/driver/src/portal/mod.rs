//! The desktop's portal: `org.freedesktop.portal.Desktop` on a launch's
//! session bus (bus.rs), as xdg-desktop-portal is on a desktop's, answered by
//! the driver on a thread of its own, with an interface per file: the
//! Notification portal (notification.rs). What the driver asks of it, to read
//! what the app shows or to press it, comes back to the event loop as events.
//!
//! The interfaces handle calls one at a time, in the order they come, so a
//! read is exact: it pings the app's connections, whose answers come after
//! what the app sent before, then calls the portal itself, whose call comes
//! after those, and reads once that is handled.

mod notification;

use std::collections::HashMap;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use calloop::channel::Sender;
use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_util::StreamExt;
use zbus::wire::Variant;
use zbus::{Connection, OwnedVariant, interface};

use crate::protocol::NotificationInfo;
use notification::{List, Notification, bus_call};

/// Where the portal's interfaces are.
const PATH: &str = "/org/freedesktop/portal/desktop";
/// Where the portal's own barrier is (`Barrier`).
const BARRIER_PATH: &str = "/org/rngtk/Driver/Portal";
const BARRIER_INTERFACE: &str = "org.rngtk.Driver.Portal";
/// How long the app may take to answer, as an action's handler runs.
const CALL_TIMEOUT: Duration = Duration::from_secs(5);

/// The errors the portal answers with, as xdg-desktop-portal's.
#[derive(Debug, zbus::DBusError)]
#[zbus(prefix = "org.freedesktop.portal.Error")]
pub enum PortalError {
    #[zbus(error)]
    ZBus(zbus::Error),
    InvalidArgument(String),
    NotAllowed(String),
}

/// What the portal's thread has to say.
pub enum Event {
    /// The portal has gone.
    Failed(String),
    /// The notifications shown, as asked for.
    Notifications(Vec<NotificationInfo>),
    /// A notification pressed, once the app has answered, or why it couldn't
    /// be.
    Pressed(Result<(), String>),
}

enum Request {
    /// Reads the notifications that the app process `pid` started has sent.
    Read { pid: u32 },
    /// Presses a notification, or its button.
    Press { id: String, button: Option<String> },
}

/// The portal on a launch's session bus, and the thread that answers it.
/// Dropped, it stops the thread.
pub struct Portal {
    requests: UnboundedSender<Request>,
}

impl Portal {
    /// Answers the portal on the bus at `address`, on a thread that sends
    /// what it has to say to `events`, and returns once it owns the
    /// portal's name.
    ///
    /// # Errors
    ///
    /// If the thread can't start, or connect to the bus.
    pub fn start(address: &str, events: Sender<Event>) -> Result<Self, String> {
        let (requests, requested) = unbounded();
        let (connected, has_connected) = mpsc::sync_channel(1);
        let address = address.to_owned();
        thread::Builder::new()
            .name("portal".to_owned())
            .spawn(move || {
                zbus::block_on(async {
                    let list = List::default();
                    match connect(&address, &list).await {
                        Ok(connection) => {
                            let _ = connected.send(Ok(()));
                            if let Err(error) = serve(&connection, &list, requested, &events).await
                            {
                                let _ = events.send(Event::Failed(error));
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
        Ok(Self { requests })
    }

    /// Asks for the notifications the app process `pid` started has sent,
    /// which come as `Event::Notifications`. Returns false if the thread
    /// has ended.
    pub fn read_notifications(&self, pid: u32) -> bool {
        self.requests.unbounded_send(Request::Read { pid }).is_ok()
    }

    /// Presses the notification `id`, or its button labeled `button`, which
    /// comes as `Event::Pressed`. Returns false if the thread has ended.
    pub fn press(&self, id: String, button: Option<String>) -> bool {
        self.requests
            .unbounded_send(Request::Press { id, button })
            .is_ok()
    }
}

/// Connects to the bus at `address`, answering the portal's interfaces with
/// `list`, under the portal's name.
async fn connect(address: &str, list: &List) -> Result<Connection, String> {
    zbus::connection::Builder::address(address)
        .method_timeout(CALL_TIMEOUT)
        .serve_at(PATH, Notification { list: list.clone() })
        .serve_at(BARRIER_PATH, Barrier)
        .name("org.freedesktop.portal.Desktop")
        .build()
        .await
        .map_err(|error| format!("the desktop's portal failed: {error}"))
}

/// What the portal calls itself, so that what came before the call is
/// handled once it is answered.
struct Barrier;

#[allow(clippy::unused_self)]
#[interface(name = "org.rngtk.Driver.Portal", spawn = false)]
impl Barrier {
    fn pass(&self) {}
}

/// Answers the driver's requests, one at a time, until the launch ends.
async fn serve(
    connection: &Connection,
    list: &List,
    mut requests: UnboundedReceiver<Request>,
    events: &Sender<Event>,
) -> Result<(), String> {
    while let Some(request) = requests.next().await {
        let event = match request {
            Request::Read { pid } => {
                handle_pending(connection, pid)
                    .await
                    .map_err(|error| format!("the desktop's portal failed: {error}"))?;
                Event::Notifications(list.infos())
            }
            Request::Press { id, button } => {
                Event::Pressed(press(connection, list, &id, button).await)
            }
        };
        if events.send(event).is_err() {
            return Ok(());
        }
    }
    Ok(())
}

/// Returns once the portal has handled what the app process `pid` started
/// sent it before now: pings its connections, then passes the barrier.
async fn handle_pending(connection: &Connection, pid: u32) -> zbus::Result<()> {
    let names: Vec<String> = bus_call(connection, "ListNames", &()).await?;
    for name in names.iter().filter(|name| name.starts_with(':')) {
        let owner_pid: Result<u32, _> =
            bus_call(connection, "GetConnectionUnixProcessID", name).await;
        if owner_pid.is_ok_and(|owner_pid| owner_pid == pid) {
            // A connection that has gone has nothing pending.
            let _ = connection
                .call_method(
                    Some(name.as_str()),
                    "/",
                    Some("org.freedesktop.DBus.Peer"),
                    "Ping",
                    &(),
                )
                .await;
        }
    }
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

/// The object path a `GApplication` with the ID `app_id` exports itself at.
fn application_path(app_id: &str) -> String {
    format!("/{}", app_id.replace('.', "/").replace('-', "_"))
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use calloop::channel::{Channel, channel};
    use zbus::wire::Variant;

    use super::*;
    use crate::bus::Bus;

    const APP_ID: &str = "dev.rngtk.PortalTest";

    /// The actions the app was asked to activate: each one's name, and its
    /// parameter, in text.
    type Activated = std::sync::Arc<Mutex<Vec<(String, Vec<String>)>>>;

    /// The app's `org.freedesktop.Application`, which records the actions
    /// it is asked to activate.
    struct Application {
        activated: Activated,
    }

    #[allow(clippy::unused_self, clippy::needless_pass_by_value)]
    #[interface(name = "org.freedesktop.Application")]
    impl Application {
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
        events: Channel<Event>,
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
            let bus = Bus::session(&dir).unwrap();
            let (sender, events) = channel();
            let portal = Portal::start(bus.address(), sender).unwrap();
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
                events,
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
            assert!(self.portal.read_notifications(std::process::id()));
            match self.events.recv().unwrap() {
                Event::Notifications(notifications) => notifications,
                _ => panic!("the portal answered something else"),
            }
        }

        fn press(&self, id: &str, button: Option<&str>) -> Result<(), String> {
            assert!(
                self.portal
                    .press(id.to_owned(), button.map(ToOwned::to_owned))
            );
            match self.events.recv().unwrap() {
                Event::Pressed(pressed) => pressed,
                _ => panic!("the portal answered something else"),
            }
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
}
