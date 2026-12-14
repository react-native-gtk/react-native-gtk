//! The app's profiler marks, as sysprof collects them: the automation tool
//! hands the app one end of a socket pair as `SYSPROF_CONTROL_FD`, and each
//! thread of the app that marks something, in each library that links
//! sysprof's collector (`GLib`, GIO, GTK), asks on it for a ring buffer, with
//! `CreatRing\0`, and gets a memfd, which it writes its marks to.
//!
//! A thread of its own answers and drains the rings, as the app's thread
//! waits for its ring, and a full ring holds its writer up for as long as a
//! second: the automation tool's main loop may be busy for longer, encoding a
//! screenshot. It wakes every few milliseconds, only while a launch with
//! `profile` runs: once the app has gone, it drains the rings a last time and
//! ends, and the marks stay to be read.

mod capture;
mod ring;

use std::io::{self, IoSlice};
use std::mem::MaybeUninit;
use std::os::fd::{AsFd, OwnedFd};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::net::{
    AddressFamily, SendAncillaryBuffer, SendAncillaryMessage, SendFlags, SocketFlags, SocketType,
    sendmsg, socketpair,
};

pub use capture::Mark;
use ring::Ring;

/// What a thread of the app asks for its ring with.
const CREATE_RING: &[u8; 10] = b"CreatRing\0";

/// How long each ring's body is: thousands of marks, many times what an app
/// marks between two drains.
const RING_BODY_SIZE: usize = 1 << 20;

/// How often the rings are drained.
const DRAIN_INTERVAL: Duration = Duration::from_millis(10);

/// The collector of a launch's app.
pub struct Profiler {
    shared: Arc<Shared>,
    thread: Option<JoinHandle<()>>,
}

/// What the profiler's thread shares with the automation tool.
struct Shared {
    stop: AtomicBool,
    /// The marks so far, in the order they were drained, which is neither
    /// the order of their times, as a span is marked once it ends, nor the
    /// order they were made in across the app's threads.
    marks: Mutex<Vec<Mark>>,
}

impl Profiler {
    /// Starts the profiler, and returns it with the socket's end to hand to
    /// the app.
    ///
    /// # Errors
    ///
    /// If the socket or the thread can't be made.
    pub fn start() -> io::Result<(Self, OwnedFd)> {
        let (control, app_end) = socketpair(
            AddressFamily::UNIX,
            SocketType::STREAM,
            SocketFlags::CLOEXEC | SocketFlags::NONBLOCK,
            None,
        )?;
        let shared = Arc::new(Shared {
            stop: AtomicBool::new(false),
            marks: Mutex::new(Vec::new()),
        });
        let thread = thread::Builder::new().name("profiler".to_owned()).spawn({
            let shared = Arc::clone(&shared);
            move || collect(&control, &shared)
        })?;
        Ok((
            Self {
                shared,
                thread: Some(thread),
            },
            app_end,
        ))
    }

    /// The marks drained after the first `from`, in time order, and how many
    /// have been drained, where the next read starts.
    pub fn marks(&self, from: usize) -> (Vec<Mark>, usize) {
        let marks = lock(&self.shared.marks);
        let mut read = marks.get(from..).unwrap_or_default().to_vec();
        read.sort_by_key(|mark| mark.time_ns);
        (read, marks.len())
    }

    /// Drains the rings a last time, once the app has gone, and ends the
    /// thread.
    pub fn stop(&mut self) {
        self.shared.stop.store(true, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl Drop for Profiler {
    fn drop(&mut self) {
        self.stop();
    }
}

fn lock(marks: &Mutex<Vec<Mark>>) -> std::sync::MutexGuard<'_, Vec<Mark>> {
    marks
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// The profiler's thread: answers the app's threads, and drains their rings,
/// until it is stopped, with a last drain then.
fn collect(control: &OwnedFd, shared: &Shared) {
    let mut control = Some(control);
    let mut request = Vec::new();
    let mut rings = Vec::new();
    loop {
        let stopping = shared.stop.load(Ordering::SeqCst);
        match control {
            Some(socket) if !stopping => {
                if readable(socket) && !answer(socket, &mut request, &mut rings) {
                    control = None;
                }
            }
            _ if !stopping => thread::sleep(DRAIN_INTERVAL),
            _ => {}
        }
        let mut drained = Vec::new();
        for ring in &rings {
            ring.drain(|bytes| {
                let (length, mark) = capture::read_frame(bytes)?;
                drained.extend(mark);
                Some(length)
            });
        }
        if !drained.is_empty() {
            lock(&shared.marks).append(&mut drained);
        }
        if stopping {
            return;
        }
    }
}

/// Waits until the socket has something to read, for as long as the drains
/// are apart.
fn readable(socket: &OwnedFd) -> bool {
    let mut fds = [PollFd::new(socket, PollFlags::IN)];
    let timeout = Timespec::try_from(DRAIN_INTERVAL).expect("the interval fits a timespec");
    matches!(poll(&mut fds, Some(&timeout)), Ok(1))
}

/// Reads the app's requests, and answers each with a new ring. Returns
/// whether the socket is still to be read: the app has closed it, or asked
/// for something else.
fn answer(socket: &OwnedFd, request: &mut Vec<u8>, rings: &mut Vec<Ring>) -> bool {
    let mut buffer = [0_u8; 256];
    loop {
        match rustix::io::read(socket, &mut buffer) {
            Ok(0) => return false,
            Ok(count) => request.extend_from_slice(&buffer[..count]),
            Err(rustix::io::Errno::AGAIN) => break,
            Err(rustix::io::Errno::INTR) => {}
            Err(_) => return false,
        }
    }
    while request.len() >= CREATE_RING.len() {
        if request[..CREATE_RING.len()] != CREATE_RING[..] {
            return false;
        }
        request.drain(..CREATE_RING.len());
        match Ring::new(RING_BODY_SIZE).and_then(|ring| send_fd(socket, &ring).map(|()| ring)) {
            Ok(ring) => rings.push(ring),
            Err(error) => {
                eprintln!("rngtk-automation: the app's profiler ring could not be made: {error}");
                return false;
            }
        }
    }
    true
}

/// Sends the ring's memfd, with a byte, as the app's collector receives it.
fn send_fd(socket: &OwnedFd, ring: &Ring) -> io::Result<()> {
    let fds = [ring.memfd()];
    let mut space = [MaybeUninit::uninit(); rustix::cmsg_space!(ScmRights(1))];
    let mut ancillary = SendAncillaryBuffer::new(&mut space);
    ancillary.push(SendAncillaryMessage::ScmRights(&fds));
    loop {
        match sendmsg(
            socket.as_fd(),
            &[IoSlice::new(&[0])],
            &mut ancillary,
            SendFlags::NOSIGNAL,
        ) {
            Ok(_) => return Ok(()),
            Err(rustix::io::Errno::INTR) => {}
            Err(error) => return Err(error.into()),
        }
    }
}
