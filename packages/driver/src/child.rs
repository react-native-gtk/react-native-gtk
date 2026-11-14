//! What the driver starts, the app and the accessibility bus's daemons,
//! dies with it, however it ends, so a killed driver leaves nothing running.

use std::os::unix::process::CommandExt;
use std::process::Command;

use rustix::process::{Signal, getpid, getppid, set_parent_process_death_signal};

/// Has the process `command` starts killed once the thread that starts it
/// ends: the driver's main thread for the app, the accessibility thread,
/// which ends with the launch, for the daemons.
pub fn dies_with_driver(command: &mut Command) {
    let driver = getpid();
    // SAFETY: between fork and exec the closure makes only system calls,
    // which are async-signal-safe, and allocates nothing.
    #[allow(unsafe_code)]
    unsafe {
        command.pre_exec(move || {
            set_parent_process_death_signal(Some(Signal::KILL))?;
            // The driver may have gone before the signal was asked for.
            if getppid() != Some(driver) {
                return Err(std::io::ErrorKind::Interrupted.into());
            }
            Ok(())
        });
    }
}
