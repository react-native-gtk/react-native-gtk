//! The Inhibit portal, and the session it says the state of, which the
//! automation tool ends as a desktop does at logout (`end`): it says the session is
//! about to end, waits for the app to answer and to let go of what holds
//! logout off, then says it ends, at which GTK quits the app.

// zbus's interfaces read the arguments the methods don't use.
#![allow(clippy::used_underscore_binding)]

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use futures_channel::oneshot;
use futures_util::future::{Either, select};
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::wire::Variant;
use zbus::{Connection, ObjectPath, OwnedObjectPath, OwnedVariant, interface};

use super::{PATH, PortalError, handle_path};

const INTERFACE: &str = "org.freedesktop.portal.Inhibit";
/// The session's states, as `StateChanged` says them.
const QUERY_END: u32 = 2;
const ENDING: u32 = 3;
/// What `Inhibit`'s flags say for logout.
const LOGOUT: u32 = 1;

/// What the session's monitors and inhibitions are, and what waits for them
/// to change.
#[derive(Clone, Default)]
pub struct Session(Arc<Mutex<SessionState>>);

#[derive(Default)]
struct SessionState {
    /// Each monitor's session handle, and whether it has answered that the
    /// session is about to end.
    monitors: Vec<(OwnedObjectPath, bool)>,
    /// The Requests that hold logout off, until the app closes them.
    inhibitions: Vec<OwnedObjectPath>,
    waiting: Vec<oneshot::Sender<()>>,
}

impl Session {
    fn lock(&self) -> MutexGuard<'_, SessionState> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    fn changed(&self) {
        for waiting in self.lock().waiting.drain(..) {
            let _ = waiting.send(());
        }
    }

    /// Returns once every monitor has answered, and nothing holds logout
    /// off, or false at `deadline`.
    async fn wait_answered(&self, deadline: Instant) -> bool {
        loop {
            let changed = {
                let mut state = self.lock();
                if state.inhibitions.is_empty()
                    && state.monitors.iter().all(|(_, answered)| *answered)
                {
                    return true;
                }
                let (sender, changed) = oneshot::channel();
                state.waiting.push(sender);
                changed
            };
            let Some(left) = deadline.checked_duration_since(Instant::now()) else {
                return false;
            };
            let (timer, timed_out) = oneshot::channel::<()>();
            thread::spawn(move || {
                thread::sleep(left);
                let _ = timer.send(());
            });
            if let Either::Right(_) = select(changed, timed_out).await {
                return false;
            }
        }
    }
}

/// Ends the session, as a desktop does at logout: says it is about to end,
/// then, once every monitor has answered and nothing holds logout off, that
/// it ends. An app that holds logout off for `timeout`, or monitors no
/// session, isn't told it ends, and runs on, as `close` then finds.
///
/// # Errors
///
/// If the portal fails.
pub async fn end(
    connection: &Connection,
    session: &Session,
    timeout: Duration,
) -> zbus::Result<()> {
    let monitors: Vec<OwnedObjectPath> = {
        let mut state = session.lock();
        for (_, answered) in &mut state.monitors {
            *answered = false;
        }
        state
            .monitors
            .iter()
            .map(|(handle, _)| handle.clone())
            .collect()
    };
    for handle in &monitors {
        state_changed(connection, handle, QUERY_END).await?;
    }
    if monitors.is_empty() || !session.wait_answered(Instant::now() + timeout).await {
        return Ok(());
    }
    for handle in &monitors {
        state_changed(connection, handle, ENDING).await?;
    }
    Ok(())
}

/// Says the session monitored at `handle` is in `state`.
async fn state_changed(
    connection: &Connection,
    handle: &OwnedObjectPath,
    state: u32,
) -> zbus::Result<()> {
    let mut changed: HashMap<&str, Variant<'_>> = HashMap::new();
    changed.insert("screensaver-active", Variant::from(false));
    changed.insert("session-state", Variant::from(state));
    connection
        .emit_signal(
            None::<&str>,
            PATH,
            INTERFACE,
            "StateChanged",
            &(handle, changed),
        )
        .await
}

pub struct Inhibit {
    pub session: Session,
}

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.Inhibit", spawn = false)]
impl Inhibit {
    /// Inhibits what `flags` says, until the app closes the Request.
    async fn inhibit(
        &self,
        _window: String,
        flags: u32,
        options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        let handle = request_handle(options, &header)?;
        let logout = flags & LOGOUT != 0;
        connection
            .object_server()
            .at(
                &handle,
                Inhibition {
                    session: self.session.clone(),
                },
            )
            .await?;
        if logout {
            self.session.lock().inhibitions.push(handle.clone());
        }
        Ok(handle)
    }

    /// Monitors the session, whose state comes as `StateChanged` on the
    /// session handle the options' token makes.
    async fn create_monitor(
        &self,
        _window: String,
        mut options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        let token = take_token(&mut options, "session_handle_token")?.ok_or_else(|| {
            PortalError::InvalidArgument("`session_handle_token` is missing".to_owned())
        })?;
        let session_handle = object_path(&format!(
            "/org/freedesktop/portal/desktop/session/{}/{token}",
            sender_part(&header)?
        ))?;
        let handle = request_handle(options, &header)?;
        connection
            .object_server()
            .at(
                &handle,
                Inhibition {
                    session: self.session.clone(),
                },
            )
            .await?;
        self.session.lock().monitors.push((session_handle, false));
        Ok(handle)
    }

    /// Answers that the session is about to end, for the monitor's session.
    fn query_end_response(&self, session_handle: OwnedObjectPath) {
        for (handle, answered) in &mut self.session.lock().monitors {
            if *handle == session_handle {
                *answered = true;
            }
        }
        self.session.changed();
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        3
    }
}

/// The Request a call answers on, at the path its options' token makes.
fn request_handle(
    mut options: HashMap<String, OwnedVariant>,
    header: &Header<'_>,
) -> Result<OwnedObjectPath, PortalError> {
    let token = take_token(&mut options, "handle_token")?.unwrap_or_else(|| "inhibit".to_owned());
    let sender = header
        .sender()
        .map(ToString::to_string)
        .ok_or_else(|| PortalError::InvalidArgument("the call has no sender".to_owned()))?;
    handle_path(&sender, &token).map_err(PortalError::InvalidArgument)
}

fn take_token(
    options: &mut HashMap<String, OwnedVariant>,
    key: &str,
) -> Result<Option<String>, PortalError> {
    options
        .remove(key)
        .map(String::try_from)
        .transpose()
        .map_err(|_| PortalError::InvalidArgument(format!("`{key}` must be a string")))
}

/// The caller's unique name, as the portal's paths have it.
fn sender_part(header: &Header<'_>) -> Result<String, PortalError> {
    header
        .sender()
        .map(|sender| sender.trim_start_matches(':').replace('.', "_"))
        .ok_or_else(|| PortalError::InvalidArgument("the call has no sender".to_owned()))
}

fn object_path(path: &str) -> Result<OwnedObjectPath, PortalError> {
    ObjectPath::try_from(path)
        .map(OwnedObjectPath::from)
        .map_err(|_| PortalError::InvalidArgument(format!("{path} is no object path")))
}

/// A Request with no answer, which the app closes as it ends an inhibition.
struct Inhibition {
    session: Session,
}

#[interface(name = "org.freedesktop.portal.Request", spawn = false)]
impl Inhibition {
    async fn close(
        &self,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        #[zbus(object_server)] server: &zbus::ObjectServer,
    ) -> zbus::fdo::Result<()> {
        self.session
            .lock()
            .inhibitions
            .retain(|handle| handle.as_ref() != *emitter.path());
        self.session.changed();
        server.remove::<Self, _>(emitter.path()).await?;
        Ok(())
    }
}
