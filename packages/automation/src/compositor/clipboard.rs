//! The clipboard, as another app copies to it: text the compositor offers as
//! the clipboard's selection, which the app pastes, until the app copies.

use std::fs::File;
use std::io::Write;
use std::os::fd::OwnedFd;
use std::sync::Arc;

use smithay::input::Seat;
use smithay::wayland::selection::data_device::set_data_device_selection;
use smithay::wayland::selection::{SelectionHandler, SelectionTarget};

use super::Compositor;

/// The type text is offered as, which GTK pastes as a string.
const TEXT: &str = "text/plain;charset=utf-8";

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
}

impl SelectionHandler for Compositor {
    /// What another app copied.
    type SelectionUserData = Arc<str>;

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
