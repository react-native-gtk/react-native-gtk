//! What the automation tool starts, the app and its buses' daemons,
//! dies with it, however it ends, so a killed automation tool leaves nothing running.

use std::os::unix::process::CommandExt;
use std::process::Command;

use rustix::process::{Signal, getpid, getppid, set_parent_process_death_signal};

/// Has the process `command` starts killed once the thread that starts it
/// ends, as Linux ties the signal to the thread: so the automation tool starts the
/// app and its buses' daemons on its main thread, which lasts as long as it
/// does.
pub fn dies_with_automation(command: &mut Command) {
    let automation = getpid();
    // SAFETY: between fork and exec the closure makes only system calls,
    // which are async-signal-safe, and allocates nothing.
    #[allow(unsafe_code)]
    unsafe {
        command.pre_exec(move || {
            set_parent_process_death_signal(Some(Signal::KILL))?;
            // The automation tool may have gone before the signal was asked for.
            if getppid() != Some(automation) {
                return Err(std::io::ErrorKind::Interrupted.into());
            }
            Ok(())
        });
    }
}
