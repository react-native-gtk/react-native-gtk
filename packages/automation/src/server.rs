//! Serves the protocol (protocol.rs), a request on each line and a reply on
//! each line, on a connection: standard input and output, for the program
//! that started the automation tool, such as the tests' harness, or a connection to
//! a Unix socket, as a session, which an agent's commands make, one after
//! the other, each with requests of its own.
//!
//! A connection is read as it becomes readable, and its replies are written
//! as it takes them, never blocking: what it doesn't take yet waits until it
//! does, so a reader that stops reading never holds up the event loop.
//!
//! On standard input and output, the automation tool stops on `shutdown`, or once
//! its input ends, as when the program that started it has gone. On a
//! socket, it stops on `shutdown`, or once nobody has spoken to it for its
//! idle time, so a forgotten session doesn't keep an app running. Either
//! stops on SIGTERM, SIGINT or SIGHUP too, as it does on `shutdown`.
//!
//! On a socket, once it serves, it writes `listening` on a line of its
//! standard output, which it writes nothing else to, so the program that
//! started the session knows it can connect.

use std::cell::{Cell, RefCell};
use std::io::{self, Write as _};
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

use calloop::generic::Generic;
use calloop::signals::{Signal, Signals};
use calloop::timer::{TimeoutAction, Timer};
use calloop::{EventLoop, Interest, LoopHandle, Mode, PostAction};
use rustix::fs::{OFlags, fcntl_getfl, fcntl_setfl};
use rustix::io::Errno;

use crate::automation::Automation;
use crate::desktop::Desktop;
use crate::protocol::{self, Reply, ReplySink};

/// Serves the protocol on standard input and output, until `shutdown` or the
/// end of the input.
///
/// # Errors
///
/// If the event loop or the desktop can't start, or standard input or
/// output can't be polled.
pub fn serve_stdio() -> io::Result<()> {
    let mut event_loop: EventLoop<'static, Automation> =
        EventLoop::try_new().map_err(io::Error::other)?;
    let mut automation = new_automation(&event_loop)?;
    let output = NonBlocking::new(io::stdout().as_fd().try_clone_to_owned()?)?;
    connect(
        &automation,
        io::stdin().as_fd().try_clone_to_owned()?,
        output.fd.try_clone()?,
        |_| {},
        |automation| {
            automation.end_launch();
            automation.signal.stop();
        },
    )?;
    run(&mut event_loop, &mut automation)
}

/// Serves the protocol on a Unix socket at `path`, until `shutdown` or until
/// nobody has sent a request for `idle_timeout`.
///
/// # Errors
///
/// If something listens on the socket already, or the socket, the event
/// loop or the desktop can't be made.
pub fn serve_socket(path: &Path, idle_timeout: Duration) -> io::Result<()> {
    if UnixStream::connect(path).is_ok() {
        return Err(io::Error::new(
            io::ErrorKind::AddrInUse,
            format!("an automation tool serves on {} already", path.display()),
        ));
    }
    let _ = std::fs::remove_file(path);
    let listener = UnixListener::bind(path)?;
    let _socket = RemoveOnDrop(path.to_owned());

    let mut event_loop: EventLoop<'static, Automation> =
        EventLoop::try_new().map_err(io::Error::other)?;
    let mut automation = new_automation(&event_loop)?;
    let last_request = Rc::new(Cell::new(Instant::now()));
    let requested = last_request.clone();
    event_loop
        .handle()
        .insert_source(
            Generic::new(listener, Interest::READ, Mode::Level),
            move |_, listener, automation| {
                let Ok((stream, _)) = listener.accept() else {
                    return Ok(PostAction::Continue);
                };
                let requested = requested.clone();
                let connected = stream.set_nonblocking(true).and_then(|()| {
                    let output = stream.as_fd().try_clone_to_owned()?;
                    connect(
                        automation,
                        OwnedFd::from(stream),
                        output,
                        move |_| requested.set(Instant::now()),
                        |_| {},
                    )
                });
                if let Err(error) = connected {
                    eprintln!("rngtk-automation: a connection could not be served: {error}");
                }
                Ok(PostAction::Continue)
            },
        )
        .map_err(|error| io::Error::other(error.error))?;
    event_loop
        .handle()
        .insert_source(
            Timer::from_duration(idle_timeout),
            move |_, (), automation| {
                let idle = last_request.get().elapsed();
                if idle >= idle_timeout {
                    eprintln!(
                        "rngtk-automation: nobody spoke to the session for {} minutes: it stops",
                        idle_timeout.as_secs() / 60
                    );
                    automation.end_launch();
                    automation.signal.stop();
                    return TimeoutAction::Drop;
                }
                TimeoutAction::ToDuration(idle_timeout.saturating_sub(idle))
            },
        )
        .map_err(|error| io::Error::other(error.error))?;
    let mut stdout = io::stdout().lock();
    writeln!(stdout, "listening")?;
    stdout.flush()?;
    drop(stdout);
    run(&mut event_loop, &mut automation)
}

/// The automation tool on `event_loop`, which stops on SIGTERM, SIGINT or SIGHUP, as
/// on `shutdown`. The signals are blocked before any thread starts, so the
/// threads the automation tool starts block them too, and only the event loop gets
/// them; what the automation tool runs starts with none blocked.
fn new_automation(event_loop: &EventLoop<'static, Automation>) -> io::Result<Automation> {
    let signals = Signals::new(&[Signal::SIGTERM, Signal::SIGINT, Signal::SIGHUP])?;
    event_loop
        .handle()
        .insert_source(signals, |_, (), automation| {
            automation.end_launch();
            automation.signal.stop();
        })
        .map_err(|error| io::Error::other(error.error))?;
    Automation::new(event_loop, Desktop::new()?)
}

/// Runs the event loop until the automation tool stops it, then ends the launch, and
/// lets the requests its end failed reply.
fn run(
    event_loop: &mut EventLoop<'static, Automation>,
    automation: &mut Automation,
) -> io::Result<()> {
    let result = event_loop
        .run(None, automation, |automation| automation.flush())
        .map_err(io::Error::other);
    automation.end_launch();
    let _ = event_loop.dispatch(Some(Duration::ZERO), automation);
    result
}

/// Serves a connection: reads lines from `input` and answers each request,
/// after telling `requested`, with replies to `output`, which never blocks;
/// and once `input` ends, tells `ended`.
fn connect(
    automation: &Automation,
    input: OwnedFd,
    output: OwnedFd,
    requested: impl Fn(&Automation) + 'static,
    ended: impl FnOnce(&Automation) + 'static,
) -> io::Result<()> {
    let replies = Rc::new(Replies {
        fd: output,
        pending: RefCell::default(),
        polled: Cell::new(false),
        handle: automation.handle.clone(),
    });
    let sink: ReplySink = Rc::new(move |reply: &Reply| replies.send(reply));
    let mut read = Vec::new();
    let mut ended = Some(ended);
    automation
        .handle
        .insert_source(
            Generic::new(input, Interest::READ, Mode::Level),
            move |_, input, automation| {
                // Readable: what came, or nothing once it has ended. One
                // read, which a readable input answers at once.
                let mut buffer = [0_u8; 8192];
                let count = match rustix::io::read(&*input, &mut buffer) {
                    Ok(count) => count,
                    Err(Errno::INTR | Errno::AGAIN) => return Ok(PostAction::Continue),
                    Err(_) => 0,
                };
                if count == 0 {
                    if let Some(ended) = ended.take() {
                        ended(automation);
                    }
                    return Ok(PostAction::Remove);
                }
                read.extend_from_slice(&buffer[..count]);
                while let Some(end) = read.iter().position(|&byte| byte == b'\n') {
                    let line: Vec<u8> = read.drain(..=end).collect();
                    let line = String::from_utf8_lossy(&line);
                    if line.trim().is_empty() {
                        continue;
                    }
                    requested(automation);
                    match protocol::parse_request(&line) {
                        Ok(request) => automation.answer(request, &sink),
                        Err(reply) => sink(&reply),
                    }
                }
                Ok(PostAction::Continue)
            },
        )
        .map_err(|error| io::Error::other(error.error))?;
    Ok(())
}

/// A connection's replies: written as it takes them, and what it doesn't
/// take yet kept, in order, and written once it polls writable.
struct Replies {
    fd: OwnedFd,
    pending: RefCell<Vec<u8>>,
    /// Whether the connection is polled, as replies wait.
    polled: Cell<bool>,
    handle: LoopHandle<'static, Automation>,
}

impl Replies {
    /// Writes `reply` as a line, after those that wait.
    fn send(self: &Rc<Self>, reply: &Reply) {
        match serde_json::to_vec(reply) {
            Ok(line) => {
                let mut pending = self.pending.borrow_mut();
                pending.extend_from_slice(&line);
                pending.push(b'\n');
            }
            Err(error) => eprintln!("rngtk-automation: a reply could not be written: {error}"),
        }
        self.write();
    }

    /// Writes what waits, as much as the connection takes, and polls it for
    /// the rest. A connection that has gone takes all, as nobody reads it.
    fn write(self: &Rc<Self>) {
        let mut pending = self.pending.borrow_mut();
        while !pending.is_empty() {
            match rustix::io::write(&self.fd, &pending) {
                Ok(count) => drop(pending.drain(..count)),
                Err(Errno::INTR) => {}
                Err(Errno::AGAIN) => break,
                Err(error) => {
                    if error != Errno::PIPE {
                        eprintln!("rngtk-automation: a reply could not be written: {error}");
                    }
                    pending.clear();
                }
            }
        }
        if pending.is_empty() || self.polled.get() {
            return;
        }
        let polled = self.fd.try_clone().and_then(|fd| {
            let replies = Rc::clone(self);
            self.handle
                .insert_source(
                    Generic::new(fd, Interest::WRITE, Mode::Level),
                    move |_, _, _| {
                        replies.write();
                        if replies.pending.borrow().is_empty() {
                            replies.polled.set(false);
                            Ok(PostAction::Remove)
                        } else {
                            Ok(PostAction::Continue)
                        }
                    },
                )
                .map_err(|error| io::Error::other(error.error))
        });
        match polled {
            Ok(_) => self.polled.set(true),
            Err(error) => {
                eprintln!("rngtk-automation: replies could not wait to be written: {error}");
                pending.clear();
            }
        }
    }
}

/// Standard output, which never blocks while the automation tool serves on it, and
/// blocks again as it did once it is dropped, as other programs share it.
struct NonBlocking {
    fd: OwnedFd,
    flags: OFlags,
}

impl NonBlocking {
    fn new(fd: OwnedFd) -> io::Result<Self> {
        let flags = fcntl_getfl(&fd)?;
        fcntl_setfl(&fd, flags | OFlags::NONBLOCK)?;
        Ok(Self { fd, flags })
    }
}

impl Drop for NonBlocking {
    fn drop(&mut self) {
        let _ = fcntl_setfl(&self.fd, self.flags);
    }
}

/// Removes the socket's file once the session stops.
struct RemoveOnDrop(PathBuf);

impl Drop for RemoveOnDrop {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}
