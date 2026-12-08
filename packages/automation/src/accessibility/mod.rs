//! Accessibility: what reads a launch's accessibility bus (bus.rs) as
//! assistive technologies do, over AT-SPI, on a thread of its own
//! (reader.rs). The thread records what the app announces, from before the
//! app starts, and reads the app's tree when asked, answering the automation tool's
//! request that asked on a channel of its own. The bus is one launch's
//! alone, so whatever is announced on it is the app's.

mod reader;
pub mod text;
pub mod tree;

use std::sync::{Arc, Mutex, OnceLock, mpsc};
use std::thread;
use std::time::Duration;

use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_channel::oneshot;
use futures_util::{FutureExt, StreamExt, pin_mut, select};
use zbus::message::Type as MessageType;
use zbus::{Connection, MatchRule, Message, MessageStream, OwnedVariant};

use crate::bus::Bus;
use tree::{Announcement, Node, Politeness, Refs};

/// How long an object may take to answer a call, after which it is read
/// without what it didn't say.
const CALL_TIMEOUT: Duration = Duration::from_secs(5);

/// The tree of the app, with its refs, or why it couldn't be read, the
/// bus's failure included. Canceled, the bus has gone, and
/// `Accessibility::failure` says why.
pub type TreeAnswer = oneshot::Receiver<Result<Box<Node>, String>>;

/// A tree to read: the app process's that started it, and how to answer.
type Request = (u32, oneshot::Sender<Result<Box<Node>, String>>);

/// What the thread records: what the app announced, in order, and why the
/// bus has gone, once it has, said before it goes.
#[derive(Default)]
struct Recorded {
    announcements: Mutex<Vec<Announcement>>,
    failure: OnceLock<String>,
}

/// A launch's accessibility bus, and the thread that reads it. Dropped, it
/// stops the thread, then the bus.
pub struct Accessibility {
    requests: UnboundedSender<Request>,
    recorded: Arc<Recorded>,
    bus: Bus,
}

impl Accessibility {
    /// Reads `bus` on a thread of its own, and returns once what the app
    /// announces is recorded.
    ///
    /// # Errors
    ///
    /// If the thread can't start, or connect to the bus.
    pub fn start(bus: Bus) -> Result<Self, String> {
        let (requests, mut requested) = unbounded();
        let (connected, has_connected) = mpsc::sync_channel(1);
        let address = bus.address().to_owned();
        let recorded = Arc::new(Recorded::default());
        let recording = Arc::clone(&recorded);
        thread::Builder::new()
            .name("accessibility".to_owned())
            .spawn(move || {
                zbus::block_on(async {
                    match connect(&address).await {
                        Ok((connection, announcements)) => {
                            let _ = connected.send(Ok(()));
                            if let Err(error) =
                                serve(&connection, announcements, &mut requested, &recording).await
                            {
                                // Said before the requests waiting go.
                                let _ = recording.failure.set(error);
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
        Ok(Self {
            requests,
            recorded,
            bus,
        })
    }

    /// The bus's address, as `AT_SPI_BUS_ADDRESS`.
    pub fn address(&self) -> &str {
        self.bus.address()
    }

    /// The tree of the app process `pid` started. If the thread has ended,
    /// the answer is canceled.
    pub fn read_tree(&self, pid: u32) -> TreeAnswer {
        let (reply, answer) = oneshot::channel();
        let _ = self.requests.unbounded_send((pid, reply));
        answer
    }

    /// What the app announced since it started, in order.
    pub fn announcements(&self) -> Vec<Announcement> {
        lock(&self.recorded.announcements).clone()
    }

    /// Why the bus has gone, if it said.
    pub fn failure(&self) -> Option<String> {
        self.recorded.failure.get().cloned()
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

/// Reads the trees asked for, one at a time, and records what the app
/// announces, while a tree is read too, as the bus stops sending anything
/// once announcements wait unread. It ends with the launch, or once the bus
/// has gone, which it says to the tree it was reading, if any.
async fn serve(
    connection: &Connection,
    announcements: MessageStream,
    requests: &mut UnboundedReceiver<Request>,
    recorded: &Recorded,
) -> Result<(), String> {
    let mut refs = Refs::default();
    let mut announcements = announcements.fuse();
    let gone = || "the accessibility bus has gone".to_owned();
    loop {
        select! {
            request = requests.next() => {
                // The launch has ended.
                let Some((pid, reply)) = request else { return Ok(()) };

                let tree = reader::read_tree(connection, pid).fuse();
                pin_mut!(tree);
                let mut tree = loop {
                    select! {
                        tree = tree => break tree,
                        message = announcements.next() => {
                            let Some(message) = message else {
                                let _ = recorded.failure.set(gone());
                                let _ = reply.send(Err(gone()));
                                return Err(gone());
                            };
                            forward(message, recorded);
                        }
                    }
                };
                // What the app announced before its last answer, which the
                // bus sent before that answer.
                while let Some(Some(message)) = announcements.next().now_or_never() {
                    forward(message, recorded);
                }
                if let Ok(application) = &mut tree {
                    refs.assign(application);
                }
                let _ = reply.send(tree.map(Box::new));
            }
            message = announcements.next() => forward(message.ok_or_else(gone)?, recorded),
        }
    }
}

/// Records what an announcement said, if it said it as AT-SPI does:
/// `(detail, politeness, unused, message, properties)`, with AT-SPI's
/// politeness, 2 for assertive.
fn forward(message: zbus::Result<Message>, recorded: &Recorded) {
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
    lock(&recorded.announcements).push(Announcement {
        politeness: if politeness == 2 {
            Politeness::Assertive
        } else {
            Politeness::Polite
        },
        text,
    });
}

/// `mutex`'s value, which a thread that panicked holding it left whole: a
/// push is all it does.
fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}
