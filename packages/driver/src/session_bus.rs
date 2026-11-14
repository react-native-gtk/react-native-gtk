//! A launch's session bus, as a desktop has one, so the app registers its
//! application ID on it as on a desktop, alone on it, whatever runs on the
//! person's own: D-Bus's daemon, with nothing it starts on demand, so
//! nothing of the system's starts for the app. It is killed with the launch,
//! or with the driver (child.rs).

use std::io::{self, BufRead, BufReader};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

/// How long D-Bus's daemon may take to listen.
const START_TIMEOUT: Duration = Duration::from_secs(5);

pub struct SessionBus {
    daemon: Child,
    address: String,
}

impl SessionBus {
    /// Starts a session bus listening in `dir`, and returns once it does.
    ///
    /// # Errors
    ///
    /// If D-Bus's daemon isn't installed, or doesn't start in time.
    pub fn start(dir: &Path) -> io::Result<Self> {
        let config = dir.join("session-bus.conf");
        std::fs::write(&config, config_text(dir))?;
        let mut command = Command::new("dbus-daemon");
        command
            .arg("--nofork")
            .arg(format!("--config-file={}", config.display()))
            .arg("--print-address")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        crate::child::dies_with_driver(&mut command);
        let mut daemon = command.spawn().map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                io::Error::new(
                    error.kind(),
                    "the desktop needs D-Bus's daemon: dnf install dbus-daemon",
                )
            } else {
                error
            }
        })?;
        // It prints its address once it listens.
        let stdout = daemon.stdout.take().expect("its output is piped");
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || {
            let mut address = String::new();
            let read = BufReader::new(stdout).read_line(&mut address);
            let _ = sender.send(read.map(|_| address.trim().to_owned()));
        });
        let address = match receiver.recv_timeout(START_TIMEOUT) {
            Ok(Ok(address)) if !address.is_empty() => address,
            _ => {
                let _ = daemon.kill();
                let _ = daemon.wait();
                return Err(io::Error::other(
                    "D-Bus's daemon did not start a session bus",
                ));
            }
        };
        Ok(Self { daemon, address })
    }

    /// The address apps connect to, as `DBUS_SESSION_BUS_ADDRESS`.
    pub fn address(&self) -> &str {
        &self.address
    }
}

impl Drop for SessionBus {
    fn drop(&mut self) {
        let _ = self.daemon.kill();
        let _ = self.daemon.wait();
    }
}

/// The bus's configuration: a session bus listening in `dir`, open to every
/// connection, which starts no service.
fn config_text(dir: &Path) -> String {
    format!(
        r#"<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>session</type>
  <listen>unix:dir={}</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
</busconfig>
"#,
        dir.display()
    )
}
