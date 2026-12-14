//! Mutter, GNOME's compositor, headless, for a launch with `compositor`
//! `mutter`: the machine's own, with a virtual monitor, listening at the
//! launch's socket, on the app's session bus, and the system's bus, as on a
//! desktop. It draws on the machine's GPU, as the app does, and starts no
//! Xwayland. It writes its log to the launch's directory, and is killed with
//! the launch, in a process group of its own, or with the automation tool
//! (child.rs).

use std::fs::File;
use std::io;
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

use rustix::process::{Pid, Signal, kill_process_group};

/// How much of the end of its log an error about Mutter shows.
const LOG_TAIL_LINES: usize = 20;

pub struct Mutter {
    process: Child,
    log: PathBuf,
}

impl Mutter {
    /// Starts Mutter, with its home and its log in `dir`, its socket
    /// `display` in `runtime_dir`, on the session bus at `session_bus`, with
    /// a monitor `width` by `height`.
    ///
    /// # Errors
    ///
    /// If Mutter isn't installed, or doesn't start.
    pub fn start(
        dir: &Path,
        runtime_dir: &Path,
        display: &str,
        session_bus: &str,
        (width, height): (u16, u16),
    ) -> Result<Self, String> {
        let home = dir.join("mutter");
        let log = dir.join("mutter.log");
        let output = std::fs::create_dir_all(&home)
            .and_then(|()| File::create(&log))
            .map_err(|error| format!("Mutter's home could not be made: {error}"))?;
        let mut command = Command::new("mutter");
        command
            .args(["--headless", "--no-x11", "--wayland-display", display])
            .arg("--virtual-monitor")
            .arg(format!("{width}x{height}@60"))
            .env_clear()
            .envs(std::env::var_os("PATH").map(|path| ("PATH", path)))
            .env("HOME", &home)
            .env("XDG_RUNTIME_DIR", runtime_dir)
            .env("DBUS_SESSION_BUS_ADDRESS", session_bus)
            // Its settings' defaults, never the machine's dconf.
            .env("GSETTINGS_BACKEND", "memory")
            .env("LANG", "C.UTF-8")
            .stdin(Stdio::null())
            .stdout(Stdio::from(output.try_clone().map_err(|error| {
                format!("Mutter's log could not be opened: {error}")
            })?))
            .stderr(Stdio::from(output))
            .process_group(0);
        crate::child::start_as_child(&mut command);
        let process = command.spawn().map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                "a launch on Mutter takes the machine's Mutter, GNOME's compositor, and `mutter` is on no directory of the automation tool's PATH".to_owned()
            } else {
                format!("Mutter could not start: {error}")
            }
        })?;
        Ok(Self { process, log })
    }

    /// Why Mutter has gone, once it has, with the end of its log.
    pub fn exited(&mut self) -> Option<String> {
        let status = self.process.try_wait().ok().flatten()?;
        let log = std::fs::read_to_string(&self.log).unwrap_or_default();
        let lines: Vec<&str> = log.lines().collect();
        let tail = lines[lines.len().saturating_sub(LOG_TAIL_LINES)..].join("\n");
        Some(format!(
            "Mutter exited with {status}. Its log ends:\n{tail}"
        ))
    }
}

impl Drop for Mutter {
    fn drop(&mut self) {
        let _ = kill_process_group(Pid::from_child(&self.process), Signal::KILL);
        let _ = self.process.wait();
    }
}
