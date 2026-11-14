//! Accessibility: a launch's own accessibility bus, which the app is started
//! on, and what reads it as assistive technologies do, over AT-SPI, on a
//! thread of its own (bus.rs, reader.rs). The thread starts the bus and its
//! registry, records what the app announces from then on, and reads the
//! app's tree when asked; what it has to say comes to the event loop as
//! events. The bus is one launch's alone, so whatever is announced on it is
//! the app's.

mod bus;
mod reader;
pub mod text;
pub mod tree;

use std::io;
use std::path::PathBuf;
use std::thread;
use std::time::Duration;

use calloop::channel::Sender;
use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_util::{FutureExt, StreamExt, pin_mut, select};
use zbus::message::Type as MessageType;
use zbus::{Connection, MatchRule, Message, MessageStream, OwnedVariant};

use bus::SharedDaemons;
use tree::{Announcement, Node, Politeness, Refs};

/// How long an object may take to answer a call, after which it is read
/// without what it didn't say.
const CALL_TIMEOUT: Duration = Duration::from_secs(5);
/// The registry's name on the bus.
const REGISTRY: &str = "org.a11y.atspi.Registry";

/// What the accessibility thread has to say.
pub enum Event {
    /// The bus and its registry run, at this address, and what the app
    /// announces is recorded.
    Ready { address: String },
    /// The bus didn't start, or has gone.
    Failed(String),
    /// The app announced something.
    Announced(Announcement),
    /// The tree asked for, with its refs, or why it couldn't be read.
    Tree(Result<Box<Node>, String>),
}

/// A launch's accessibility bus, and the thread that reads it. Dropped, it
/// stops its daemons, and the thread ends with them.
pub struct Accessibility {
    requests: UnboundedSender<u32>,
    daemons: SharedDaemons,
}

impl Accessibility {
    /// Starts the bus, listening in `dir`, on a thread that sends what it
    /// has to say to `events`: `Ready` first, or `Failed`.
    ///
    /// # Errors
    ///
    /// If the thread can't start.
    pub fn start(dir: PathBuf, events: Sender<Event>) -> io::Result<Self> {
        let daemons = SharedDaemons::default();
        let (requests, requested) = unbounded();
        let thread_daemons = daemons.clone();
        thread::Builder::new()
            .name("accessibility".to_owned())
            .spawn(move || {
                let result = zbus::block_on(run(&dir, &thread_daemons, &events, requested));
                if let Err(error) = result {
                    let _ = events.send(Event::Failed(error));
                }
            })?;
        Ok(Self { requests, daemons })
    }

    /// Asks for the tree of the app process `pid` started, which comes as
    /// `Event::Tree`. Returns false if the thread has ended.
    pub fn read_tree(&self, pid: u32) -> bool {
        self.requests.unbounded_send(pid).is_ok()
    }
}

impl Drop for Accessibility {
    fn drop(&mut self) {
        bus::stop(&self.daemons);
    }
}

/// Starts the bus and its registry, says so, then reads the trees asked
/// for, and forwards what the app announces, until the launch ends.
async fn run(
    dir: &std::path::Path,
    daemons: &SharedDaemons,
    events: &Sender<Event>,
    requests: UnboundedReceiver<u32>,
) -> Result<(), String> {
    let address = bus::start_daemon(dir, daemons).map_err(|error| error.to_string())?;
    let failed = |error: zbus::Error| format!("the accessibility bus failed: {error}");
    let connection = zbus::connection::Builder::address(address.as_str())
        .method_timeout(CALL_TIMEOUT)
        .build()
        .await
        .map_err(failed)?;
    start_registry(&connection, &address, daemons).await?;
    let announcements = MessageStream::for_match_rule(
        MatchRule::builder()
            .msg_type(MessageType::Signal)
            .interface("org.a11y.atspi.Event.Object")
            .member("Announcement")
            .build()
            .map_err(failed)?,
        &connection,
        None,
    )
    .await
    .map_err(failed)?;
    if events.send(Event::Ready { address }).is_err() {
        return Ok(());
    }
    serve(&connection, announcements, requests, events).await
}

/// Starts AT-SPI's registry on the bus, and returns once it has its name,
/// as the bus says.
async fn start_registry(
    connection: &Connection,
    address: &str,
    daemons: &SharedDaemons,
) -> Result<(), String> {
    let failed = |error: zbus::Error| format!("AT-SPI's registry did not start: {error}");
    let owners = MessageStream::for_match_rule(
        MatchRule::builder()
            .msg_type(MessageType::Signal)
            .sender("org.freedesktop.DBus")
            .interface("org.freedesktop.DBus")
            .member("NameOwnerChanged")
            .arg(0, REGISTRY)
            .build()
            .map_err(failed)?,
        connection,
        None,
    )
    .await
    .map_err(failed)?;
    bus::start_registry(address, daemons).map_err(|error| error.to_string())?;
    let has_owner: bool = connection
        .call_method(
            Some("org.freedesktop.DBus"),
            "/org/freedesktop/DBus",
            Some("org.freedesktop.DBus"),
            "NameHasOwner",
            &(REGISTRY,),
        )
        .await
        .and_then(|reply| reply.body().deserialize())
        .map_err(failed)?;
    if has_owner {
        return Ok(());
    }
    pin_mut!(owners);
    while let Some(message) = owners.next().await {
        let (_, _, owner): (String, String, String) = message
            .and_then(|message| message.body().deserialize())
            .map_err(failed)?;
        if !owner.is_empty() {
            return Ok(());
        }
    }
    Err("the accessibility bus has gone".to_owned())
}

/// Reads the trees asked for, one at a time, and forwards what the app
/// announces, while a tree is read too, as the bus stops sending anything
/// once announcements wait unread.
async fn serve(
    connection: &Connection,
    announcements: MessageStream,
    requests: UnboundedReceiver<u32>,
    events: &Sender<Event>,
) -> Result<(), String> {
    let mut refs = Refs::default();
    let mut announcements = announcements.fuse();
    let mut requests = requests.fuse();
    let gone = || "the accessibility bus has gone".to_owned();
    loop {
        select! {
            request = requests.next() => {
                // The launch has ended.
                let Some(pid) = request else { return Ok(()) };
                let reader = reader::Reader::new(connection);
                let tree = reader::read_tree(&reader, pid).fuse();
                pin_mut!(tree);
                let mut tree = loop {
                    select! {
                        tree = tree => break tree,
                        message = announcements.next() => forward(message.ok_or_else(gone)?, events),
                    }
                };
                // What the app announced before its last answer, which the
                // bus sent before that answer.
                while let Some(Some(message)) = announcements.next().now_or_never() {
                    forward(message, events);
                }
                if let Ok(application) = &mut tree {
                    refs.assign(application);
                }
                let tree = tree.map(Box::new);
                if events.send(Event::Tree(tree)).is_err() {
                    return Ok(());
                }
            }
            message = announcements.next() => forward(message.ok_or_else(gone)?, events),
        }
    }
}

/// Sends what an announcement said on, if it said it as AT-SPI does:
/// `(detail, politeness, unused, message, properties)`, with AT-SPI's
/// politeness, 2 for assertive.
fn forward(message: zbus::Result<Message>, events: &Sender<Event>) {
    type Body = (
        String,
        i32,
        i32,
        OwnedVariant,
        std::collections::HashMap<String, OwnedVariant>,
    );
    let Ok(message) = message else { return };
    let Ok((_, politeness, _, text, _)) = message.body().deserialize::<Body>() else {
        return;
    };
    let Ok(text) = String::try_from(text) else {
        return;
    };
    let _ = events.send(Event::Announced(Announcement {
        politeness: if politeness == 2 {
            Politeness::Assertive
        } else {
            Politeness::Polite
        },
        text,
    }));
}
