//! Serves the protocol (protocol.rs), a request on each line and a reply on
//! each line, and writes each notification the driver sends as a line too.
//!
//! On standard input and output, for the program that started the driver,
//! such as the tests' harness: it stops on `shutdown`, or once its input
//! ends, as when that program has gone. Or on a Unix socket, as a session,
//! which an agent's commands connect to, one after the other, each with
//! requests of its own: it stops on `shutdown`, or once nobody has spoken to
//! it for its idle time, so a forgotten session doesn't keep an app running.

use std::cell::{Cell, RefCell};
use std::io::{self, BufRead, Read, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::thread;
use std::time::{Duration, Instant};

use calloop::channel::{self, Channel, Event};
use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{EventLoop, Interest, LoopHandle, Mode, PostAction};

use crate::desktop::Desktop;
use crate::driver::Driver;
use crate::protocol::{self, Notification, NotificationSink, Reply, ReplySink};

/// Serves the protocol on standard input and output, until `shutdown` or the
/// end of the input.
///
/// # Errors
///
/// If the event loop or the desktop can't start.
pub fn serve_stdio() -> io::Result<()> {
    let mut event_loop: EventLoop<'static, Driver> =
        EventLoop::try_new().map_err(io::Error::other)?;
    let mut driver = Driver::new(
        event_loop.get_signal(),
        event_loop.handle(),
        Desktop::new()?,
        Rc::new(|notification: &Notification| write_line(&mut io::stdout().lock(), notification))
            as NotificationSink,
    );
    let sink: ReplySink = Rc::new(|reply: &Reply| write_line(&mut io::stdout().lock(), reply));
    event_loop
        .handle()
        .insert_source(read_lines(), move |event, (), driver| match event {
            Event::Msg(line) => answer(driver, &line, &sink),
            Event::Closed => {
                driver.end_launch();
                driver.signal.stop();
            }
        })
        .map_err(|error| io::Error::other(error.error))?;
    run(&mut event_loop, &mut driver)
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
            format!("a driver serves on {} already", path.display()),
        ));
    }
    let _ = std::fs::remove_file(path);
    let listener = UnixListener::bind(path)?;
    let _socket = RemoveOnDrop(path.to_owned());

    let mut event_loop: EventLoop<'static, Driver> =
        EventLoop::try_new().map_err(io::Error::other)?;
    let connections: Rc<RefCell<Vec<Rc<UnixStream>>>> = Rc::default();
    let broadcast = connections.clone();
    let mut driver = Driver::new(
        event_loop.get_signal(),
        event_loop.handle(),
        Desktop::new()?,
        Rc::new(move |notification: &Notification| {
            for stream in broadcast.borrow().iter() {
                write_line(&mut stream.as_ref(), notification);
            }
        }) as NotificationSink,
    );
    let last_request = Rc::new(Cell::new(Instant::now()));
    let handle = event_loop.handle();
    let accepted = last_request.clone();
    event_loop
        .handle()
        .insert_source(
            Generic::new(listener, Interest::READ, Mode::Level),
            move |_, listener, _| {
                if let Ok((stream, _)) = listener.accept() {
                    accept(&handle, stream, &connections, &accepted);
                }
                Ok(PostAction::Continue)
            },
        )
        .map_err(|error| io::Error::other(error.error))?;
    event_loop
        .handle()
        .insert_source(Timer::from_duration(idle_timeout), move |_, (), driver| {
            let idle = last_request.get().elapsed();
            if idle >= idle_timeout {
                eprintln!(
                    "rngtk-driver: nobody spoke to the session for {} minutes: it stops",
                    idle_timeout.as_secs() / 60
                );
                driver.end_launch();
                driver.signal.stop();
                return TimeoutAction::Drop;
            }
            TimeoutAction::ToDuration(idle_timeout.saturating_sub(idle))
        })
        .map_err(|error| io::Error::other(error.error))?;
    run(&mut event_loop, &mut driver)
}

/// Runs the event loop until the driver stops it, then ends the launch.
fn run(event_loop: &mut EventLoop<'static, Driver>, driver: &mut Driver) -> io::Result<()> {
    let result = event_loop
        .run(None, driver, Driver::flush)
        .map_err(io::Error::other);
    driver.end_launch();
    result
}

/// Answers a request's line, or says why it can't be read.
fn answer(driver: &mut Driver, line: &str, sink: &ReplySink) {
    match protocol::parse_request(line) {
        Ok(request) => protocol::dispatch(driver, request, sink),
        Err(reply) => sink(&reply),
    }
}

/// Reads the requests a connection to the socket sends, a line each, and
/// writes their replies to it, until it closes.
fn accept(
    handle: &LoopHandle<'static, Driver>,
    stream: UnixStream,
    connections: &Rc<RefCell<Vec<Rc<UnixStream>>>>,
    last_request: &Rc<Cell<Instant>>,
) {
    let stream = Rc::new(stream);
    connections.borrow_mut().push(stream.clone());
    let writer = stream.clone();
    let sink: ReplySink = Rc::new(move |reply: &Reply| write_line(&mut writer.as_ref(), reply));
    let readable = match stream.try_clone() {
        Ok(readable) => readable,
        Err(error) => {
            eprintln!("rngtk-driver: a connection could not be read: {error}");
            return;
        }
    };
    let connections = connections.clone();
    let last_request = last_request.clone();
    let mut pending = Vec::new();
    let inserted = handle.insert_source(
        Generic::new(readable, Interest::READ, Mode::Level),
        move |_, readable, driver| {
            // Readable: what came, or nothing once it has closed.
            let mut buffer = [0_u8; 8192];
            let mut reader: &UnixStream = readable;
            let count = reader.read(&mut buffer).unwrap_or(0);
            if count == 0 {
                connections
                    .borrow_mut()
                    .retain(|each| !Rc::ptr_eq(each, &stream));
                return Ok(PostAction::Remove);
            }
            pending.extend_from_slice(&buffer[..count]);
            while let Some(end) = pending.iter().position(|&byte| byte == b'\n') {
                let line: Vec<u8> = pending.drain(..=end).collect();
                let line = String::from_utf8_lossy(&line);
                if !line.trim().is_empty() {
                    last_request.set(Instant::now());
                    answer(driver, &line, &sink);
                }
            }
            Ok(PostAction::Continue)
        },
    );
    if let Err(error) = inserted {
        eprintln!(
            "rngtk-driver: a connection could not be read: {}",
            error.error
        );
    }
}

/// Removes the socket's file once the session stops.
struct RemoveOnDrop(PathBuf);

impl Drop for RemoveOnDrop {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Standard input's lines, read on a thread of its own. The channel closes
/// once the input ends.
fn read_lines() -> Channel<String> {
    let (sender, channel) = channel::channel();
    thread::spawn(move || {
        for line in io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            if line.trim().is_empty() {
                continue;
            }
            if sender.send(line).is_err() {
                break;
            }
        }
    });
    channel
}

/// Writes a reply or a notification as a line. A reader that has gone is no
/// error: its replies go nowhere.
fn write_line(out: &mut impl Write, line: &impl serde::Serialize) {
    let written = serde_json::to_writer(&mut *out, line)
        .map_err(io::Error::from)
        .and_then(|()| out.write_all(b"\n"))
        .and_then(|()| out.flush());
    if let Err(error) = written
        && error.kind() != io::ErrorKind::BrokenPipe
    {
        eprintln!("rngtk-driver: a line could not be written: {error}");
    }
}
