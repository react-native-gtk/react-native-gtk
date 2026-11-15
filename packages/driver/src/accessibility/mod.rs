//! Accessibility: what reads a launch's accessibility bus (bus.rs) as
//! assistive technologies do, over AT-SPI, on a thread of its own
//! (reader.rs). The thread records what the app announces, from before the
//! app starts, and reads the app's tree when asked; what it has to say
//! comes to the event loop as events. The bus is one launch's alone, so
//! whatever is announced on it is the app's.

mod reader;
pub mod text;
pub mod tree;

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use calloop::channel::Sender;
use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_util::{FutureExt, StreamExt, pin_mut, select};
use zbus::message::Type as MessageType;
use zbus::{Connection, MatchRule, Message, MessageStream, OwnedVariant};

use crate::bus::Bus;
use tree::{Announcement, Node, Politeness, Refs};

/// How long an object may take to answer a call, after which it is read
/// without what it didn't say.
const CALL_TIMEOUT: Duration = Duration::from_secs(5);

/// What the accessibility thread has to say.
pub enum Event {
    /// The bus has gone.
    Failed(String),
    /// The app announced something.
    Announced(Announcement),
    /// The tree asked for, with its refs, or why it couldn't be read.
    Tree(Result<Box<Node>, String>),
}

/// A launch's accessibility bus, and the thread that reads it. Dropped, it
/// stops the thread, then the bus.
pub struct Accessibility {
    requests: UnboundedSender<u32>,
    bus: Bus,
}

impl Accessibility {
    /// Reads `bus` on a thread that sends what it has to say to `events`,
    /// and returns once what the app announces is recorded.
    ///
    /// # Errors
    ///
    /// If the thread can't start, or connect to the bus.
    pub fn start(bus: Bus, events: Sender<Event>) -> Result<Self, String> {
        let (requests, requested) = unbounded();
        let (connected, has_connected) = mpsc::sync_channel(1);
        let address = bus.address().to_owned();
        thread::Builder::new()
            .name("accessibility".to_owned())
            .spawn(move || {
                zbus::block_on(async {
                    match connect(&address).await {
                        Ok((connection, announcements)) => {
                            let _ = connected.send(Ok(()));
                            if let Err(error) =
                                serve(&connection, announcements, requested, &events).await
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
            .map_err(|error| format!("the accessibility thread could not start: {error}"))?;
        has_connected
            .recv()
            .map_err(|_| "the accessibility thread has ended".to_owned())??;
        Ok(Self { requests, bus })
    }

    /// The bus's address, as `AT_SPI_BUS_ADDRESS`.
    pub fn address(&self) -> &str {
        self.bus.address()
    }

    /// Asks for the tree of the app process `pid` started, which comes as
    /// `Event::Tree`. Returns false if the thread has ended.
    pub fn read_tree(&self, pid: u32) -> bool {
        self.requests.unbounded_send(pid).is_ok()
    }
}

/// Connects to the bus at `address`, and listens for what is announced.
async fn connect(address: &str) -> Result<(Connection, MessageStream), String> {
    let failed = |error: zbus::Error| format!("the accessibility bus failed: {error}");
    let connection = zbus::connection::Builder::address(address)
        .method_timeout(CALL_TIMEOUT)
        .build()
        .await
        .map_err(failed)?;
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
    Ok((connection, announcements))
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

                let tree = reader::read_tree(connection, pid).fuse();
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
