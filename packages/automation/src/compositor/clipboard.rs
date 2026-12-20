//! The clipboard, as another app sees it: text the compositor offers as the
//! clipboard's selection, as another app copies it, which the app pastes,
//! until the app copies; and what the app copied, which the compositor reads
//! as another app pastes it.

use std::fs::File;
use std::io::{ErrorKind, Read, Write};
use std::os::fd::OwnedFd;
use std::sync::Arc;
use std::time::{Duration, Instant};

use futures_channel::oneshot;
use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::pipe::{PipeFlags, pipe_with};
use smithay::input::Seat;
use smithay::wayland::selection::data_device::{
    SelectionRequestError, current_data_device_selection_userdata,
    request_data_device_client_selection, set_data_device_selection,
};
use smithay::wayland::selection::{SelectionHandler, SelectionSource, SelectionTarget};

use super::Compositor;
use crate::protocol::{ErrorCode, Failure};

/// The type text is offered as, which GTK pastes as a string.
pub const TEXT: &str = "text/plain;charset=utf-8";
/// The types text is read as, in the order they are asked for: UTF-8 first,
/// then the plain text whose encoding no type says, read as UTF-8.
const TEXT_TYPES: [&str; 3] = [TEXT, "UTF8_STRING", "text/plain"];
/// How long the app may take to write what it copied.
const READ_TIMEOUT: Duration = Duration::from_secs(10);

/// What the clipboard holds.
pub enum Held {
    /// Nothing: no one copied, or the app took back what it copied.
    Nothing,
    /// What the `copy` action copied.
    Copied(Arc<str>),
    /// What the app copied: the types it offers it as, and its text, if it
    /// offers it as text, which comes once the app has written it.
    App {
        types: Vec<String>,
        text: Option<oneshot::Receiver<Result<String, Failure>>>,
    },
}

impl Compositor {
    /// Copies `text`, as another app does, which the client with the
    /// keyboard's focus is offered now, and another as it takes the focus.
    pub fn copy(&mut self, text: &str) {
        set_data_device_selection(
            &self.display_handle,
            &self.seat,
            vec![TEXT.to_owned()],
            Arc::from(text),
        );
    }

    /// What the clipboard holds, read as another app pastes it: the app is
    /// asked for its text, which it writes once the compositor sends it the
    /// request.
    ///
    /// # Errors
    ///
    /// If the pipe the text comes through can't be made.
    pub fn clipboard(&self) -> Result<Held, Failure> {
        if let Some(text) = current_data_device_selection_userdata(&self.seat) {
            return Ok(Held::Copied(Arc::clone(&text)));
        }
        let types = &self.copied_types;
        let text_type = TEXT_TYPES
            .into_iter()
            .find(|text| types.iter().any(|offered| offered == text));
        // A type is asked for even when none is text, as only the request
        // tells whether the app still offers what it copied.
        let Some(asked) = text_type.or_else(|| types.first().map(String::as_str)) else {
            return Ok(Held::Nothing);
        };
        let (reader, writer) = pipe_with(PipeFlags::CLOEXEC).map_err(unread)?;
        match request_data_device_client_selection(&self.seat, asked.to_owned(), writer) {
            Ok(()) => {
                // Read even when it is no text, as an app that writes to a
                // pipe no one reads can get SIGPIPE.
                let written = read(reader);
                Ok(Held::App {
                    types: types.clone(),
                    text: text_type.is_some().then_some(written),
                })
            }
            Err(SelectionRequestError::NoSelection) => Ok(Held::Nothing),
            // The type is one the app offers, and the selection the app's.
            Err(error) => Err((
                ErrorCode::Internal,
                format!("the clipboard could not be read: {error}"),
            )),
        }
    }
}

/// Reads what the app writes to `reader`, as text, on a thread of its own,
/// until it closes its end, for `READ_TIMEOUT` at most.
fn read(reader: OwnedFd) -> oneshot::Receiver<Result<String, Failure>> {
    let (reply, answer) = oneshot::channel();
    std::thread::spawn(move || {
        let _ = reply.send(read_all(File::from(reader)));
    });
    answer
}

fn read_all(mut file: File) -> Result<String, Failure> {
    let end = Instant::now() + READ_TIMEOUT;
    let mut bytes = Vec::new();
    let mut chunk = [0; 16 * 1024];
    loop {
        let left = end.saturating_duration_since(Instant::now());
        let timeout = Timespec::try_from(left).unwrap_or_default();
        let mut fds = [PollFd::new(&file, PollFlags::IN)];
        match poll(&mut fds, Some(&timeout)) {
            Ok(0) => {
                return Err((
                    ErrorCode::Timeout,
                    format!(
                        "the app did not write what it copied in {} seconds",
                        READ_TIMEOUT.as_secs()
                    ),
                ));
            }
            Ok(_) | Err(rustix::io::Errno::INTR) => {}
            Err(error) => return Err(unread(error)),
        }
        match file.read(&mut chunk) {
            Ok(0) => return Ok(String::from_utf8_lossy(&bytes).into_owned()),
            Ok(count) => bytes.extend_from_slice(&chunk[..count]),
            Err(error) if error.kind() == ErrorKind::Interrupted => {}
            Err(error) => return Err(unread(error)),
        }
    }
}

fn unread(error: impl std::fmt::Display) -> Failure {
    (
        ErrorCode::Io,
        format!("the clipboard could not be read: {error}"),
    )
}

impl SelectionHandler for Compositor {
    /// What another app copied.
    type SelectionUserData = Arc<str>;

    /// Knows the types the app offers what it copied as, which only this
    /// says.
    fn new_selection(
        &mut self,
        target: SelectionTarget,
        source: Option<SelectionSource>,
        _seat: Seat<Self>,
    ) {
        if target == SelectionTarget::Clipboard {
            self.copied_types = source.map(|source| source.mime_types()).unwrap_or_default();
        }
    }

    /// Writes what was copied to the app that pastes it, on a thread of its
    /// own, as a pipe takes only so much before the app reads it.
    fn send_selection(
        &mut self,
        _target: SelectionTarget,
        _mime_type: String,
        fd: OwnedFd,
        _seat: Seat<Self>,
        text: &Arc<str>,
    ) {
        let text = Arc::clone(text);
        std::thread::spawn(move || {
            // The app may stop reading, as it quits: what it misses is its
            // own.
            let _ = File::from(fd).write_all(text.as_bytes());
        });
    }
}
