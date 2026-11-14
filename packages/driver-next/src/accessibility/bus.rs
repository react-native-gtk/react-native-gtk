//! A launch's accessibility bus, as at-spi-bus-launcher starts a desktop's:
//! D-Bus's daemon, with a bus of the accessibility type, and AT-SPI's
//! registry on it, which GTK registers the app with as it starts. The
//! daemons are killed once the launch drops them, or the accessibility
//! thread ends (child.rs).

use std::io::{self, BufRead, BufReader};
use std::path::Path;
use std::process::{Child, ChildStdout, Command, Stdio};
use std::sync::{Arc, Mutex, PoisonError};

/// AT-SPI's registry, which keeps the apps on an accessibility bus.
const REGISTRY_DAEMON: &str = "/usr/libexec/at-spi2-registryd";
/// What a system without the daemons is told to install.
const INSTALL_HINT: &str = "accessibility needs D-Bus's daemon and AT-SPI's registry: dnf install dbus-daemon at-spi2-core";

/// The daemons a bus runs, shared by the launch, which kills them, and the
/// accessibility thread, which starts them.
#[derive(Default)]
pub struct Daemons {
    children: Vec<Child>,
    /// Whether the launch has dropped them, after which none starts.
    stopped: bool,
}

pub type SharedDaemons = Arc<Mutex<Daemons>>;

/// Kills the daemons, and those yet to start.
pub fn stop(daemons: &SharedDaemons) {
    let mut daemons = daemons.lock().unwrap_or_else(PoisonError::into_inner);
    daemons.stopped = true;
    for child in &mut daemons.children {
        let _ = child.kill();
        let _ = child.wait();
    }
    daemons.children.clear();
}

/// Starts `command` as one of `daemons`, unless they have been stopped, and
/// returns its output, if it is piped.
fn spawn(daemons: &SharedDaemons, command: &mut Command) -> io::Result<Option<ChildStdout>> {
    let mut daemons = daemons.lock().unwrap_or_else(PoisonError::into_inner);
    if daemons.stopped {
        return Err(io::Error::other("the launch has ended"));
    }
    crate::child::dies_with_driver(command);
    let mut child = command.spawn().map_err(|error| {
        if error.kind() == io::ErrorKind::NotFound {
            io::Error::new(error.kind(), INSTALL_HINT)
        } else {
            error
        }
    })?;
    let stdout = child.stdout.take();
    daemons.children.push(child);
    Ok(stdout)
}

/// Starts the bus, listening in `dir`, and returns its address once it
/// accepts connections.
///
/// # Errors
///
/// If D-Bus's daemon isn't installed, or doesn't start.
pub fn start_daemon(dir: &Path, daemons: &SharedDaemons) -> io::Result<String> {
    let config = dir.join("accessibility-bus.conf");
    std::fs::write(&config, config_text(dir))?;
    let stdout = spawn(
        daemons,
        Command::new("dbus-daemon")
            .arg("--nofork")
            .arg(format!("--config-file={}", config.display()))
            .arg("--print-address")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null()),
    )?;
    // It prints its address once it listens.
    let mut address = String::new();
    BufReader::new(stdout.expect("its output is piped")).read_line(&mut address)?;
    let address = address.trim();
    if address.is_empty() {
        return Err(io::Error::other("D-Bus's daemon did not start"));
    }
    Ok(address.to_owned())
}

/// Starts AT-SPI's registry on the bus at `address`.
///
/// # Errors
///
/// If it isn't installed.
pub fn start_registry(address: &str, daemons: &SharedDaemons) -> io::Result<()> {
    spawn(
        daemons,
        Command::new(REGISTRY_DAEMON)
            .env("AT_SPI_BUS_ADDRESS", address)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null()),
    )
    .map(drop)
}

/// The bus's configuration: of the accessibility type, as
/// at-spi-bus-launcher's, listening in `dir`, open to every connection.
fn config_text(dir: &Path) -> String {
    format!(
        r#"<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>accessibility</type>
  <listen>unix:dir={}</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*"/>
    <allow receive_type="method_call"/>
    <allow receive_type="method_return"/>
    <allow receive_type="error"/>
    <allow receive_type="signal"/>
    <allow own="*"/>
  </policy>
</busconfig>
"#,
        dir.display()
    )
}
