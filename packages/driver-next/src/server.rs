//! Serves the protocol (protocol.rs) on standard input and output, for the
//! program that started the driver, such as the tests' harness: it reads a
//! request from each line, on a thread of its own, has the driver answer it
//! on the event loop (driver.rs), and writes each reply, and each
//! notification the driver sends, as a line. It stops
//! on `shutdown`, or once its input ends, as when that program has gone.

use std::io::{self, BufRead, Write};
use std::rc::Rc;
use std::thread;

use calloop::EventLoop;
use calloop::channel::{self, Channel, Event};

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
        Rc::new(write_notification) as NotificationSink,
    );
    let sink: ReplySink = Rc::new(write_reply);
    event_loop
        .handle()
        .insert_source(read_lines(), move |event, (), driver| match event {
            Event::Msg(line) => match protocol::parse_request(&line) {
                Ok(request) => protocol::dispatch(driver, request, &sink),
                Err(reply) => sink(&reply),
            },
            Event::Closed => {
                driver.end_launch();
                driver.signal.stop();
            }
        })
        .map_err(|error| io::Error::other(error.error))?;
    let result = event_loop
        .run(None, &mut driver, Driver::flush)
        .map_err(io::Error::other);
    driver.end_launch();
    result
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

/// Writes a reply to standard output, as a line.
fn write_reply(reply: &Reply) {
    write_line(reply);
}

/// Writes a notification to standard output, as a line.
fn write_notification(notification: &Notification) {
    write_line(notification);
}

fn write_line(line: &impl serde::Serialize) {
    let mut stdout = io::stdout().lock();
    let written = serde_json::to_writer(&mut stdout, line)
        .map_err(io::Error::from)
        .and_then(|()| stdout.write_all(b"\n"))
        .and_then(|()| stdout.flush());
    // The program reading the replies has gone; the input ends with it.
    if let Err(error) = written {
        eprintln!("rngtk-driver: a line could not be written: {error}");
    }
}
