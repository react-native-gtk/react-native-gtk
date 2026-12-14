//! What the automation tool starts, the app, Mutter and its buses' daemons,
//! dies with it, however it ends, so a killed automation tool leaves nothing
//! running, and starts with no signal blocked, though the automation tool
//! blocks those it handles (server.rs), as a process inherits its mask.

use std::os::unix::process::CommandExt;
use std::process::Command;

use nix::sys::signal::{SigSet, SigmaskHow, sigprocmask};
use rustix::process::{Signal, getpid, getppid, set_parent_process_death_signal};

/// Has the process `command` starts killed once the thread that starts it
/// ends, as Linux ties the signal to the thread: so the automation tool starts the
/// app and its buses' daemons on its main thread, which lasts as long as it
/// does. It starts with no signal blocked.
pub fn start_as_child(command: &mut Command) {
    let automation = getpid();
    // SAFETY: between fork and exec the closure makes only system calls,
    // which are async-signal-safe, and allocates nothing.
    #[allow(unsafe_code)]
    unsafe {
        command.pre_exec(move || {
            sigprocmask(SigmaskHow::SIG_SETMASK, Some(&SigSet::empty()), None)?;
            set_parent_process_death_signal(Some(Signal::KILL))?;
            // The automation tool may have gone before the signal was asked for.
            if getppid() != Some(automation) {
                return Err(std::io::ErrorKind::Interrupted.into());
            }
            Ok(())
        });
    }
}
