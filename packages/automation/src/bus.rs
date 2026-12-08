//! A launch's buses, as a desktop has them, each D-Bus's daemon of its
//! own, alone with the app, whatever runs on the person's own: its session
//! bus, which starts nothing on demand, so nothing of the system's starts
//! for the app, but which lists the desktop's portal as a service it could
//! start, for a launch with one, as GTK uses a portal outside a sandbox only
//! then; its system bus, with the system's services the desktop answers
//! (`low_memory.rs`), and none of the person's; and, for a launch with
//! `accessibility`, its accessibility bus, with AT-SPI's own configuration,
//! as at-spi-bus-launcher starts it, which starts AT-SPI's registry once GTK
//! first calls it. Each listens at a path in the launch's directory and is
//! killed with the launch, in a process group of its own with what it
//! starts, as the registry outlives its buses, or with the automation tool
//! (child.rs).

use std::ffi::OsStr;
use std::io::{self, BufRead, BufReader};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

use rustix::process::{Pid, Signal, kill_process_group};
use zbus::Connection;

/// The session bus's configuration: open to every connection, and with the
/// service directory `{services}` puts in, if any. Where it listens,
/// `--address` says, but D-Bus's daemon takes no configuration without a
/// `<listen>`.
const SESSION_CONF: &str = r#"<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>session</type>
  <listen>unix:tmpdir=/tmp</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
  {services}
</busconfig>
"#;

/// The system bus's configuration: as the session bus's, without services.
const SYSTEM_CONF: &str = r#"<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>system</type>
  <listen>unix:tmpdir=/tmp</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
</busconfig>
"#;

/// The desktop's portal, as a service the session bus could start, which it
/// never does, as the automation tool owns its name before the app starts.
const PORTAL_SERVICE: &str = "[D-BUS Service]
Name=org.freedesktop.portal.Desktop
Exec=/bin/false
";

/// AT-SPI's configuration of the accessibility bus, in a data directory.
const ACCESSIBILITY_CONF: &str = "defaults/at-spi2/accessibility.conf";

pub struct Bus {
    daemon: Child,
    address: String,
}

impl Bus {
    /// Starts the launch's session bus, listening in `dir`, which lists
    /// the desktop's portal as a service with `portal`.
    ///
    /// # Errors
    ///
    /// If D-Bus's daemon isn't installed, or doesn't start.
    pub fn session(dir: &Path, portal: bool) -> io::Result<Self> {
        let services = if portal {
            let services = dir.join("services");
            std::fs::create_dir_all(&services)?;
            std::fs::write(
                services.join("org.freedesktop.portal.Desktop.service"),
                PORTAL_SERVICE,
            )?;
            format!("<servicedir>{}</servicedir>", services.display())
        } else {
            String::new()
        };
        let config = dir.join("session-bus.conf");
        std::fs::write(&config, SESSION_CONF.replace("{services}", &services))?;
        Self::start(&config, &dir.join("session-bus"), &[])
    }

    /// Starts the launch's system bus, listening in `dir`.
    ///
    /// # Errors
    ///
    /// If D-Bus's daemon isn't installed, or doesn't start.
    pub fn system(dir: &Path) -> io::Result<Self> {
        let config = dir.join("system-bus.conf");
        std::fs::write(&config, SYSTEM_CONF)?;
        Self::start(&config, &dir.join("system-bus"), &[])
    }

    /// Starts the launch's accessibility bus, listening in `dir`. What it
    /// starts, AT-SPI's registry, is on the launch's session bus, at
    /// `session_bus`.
    ///
    /// # Errors
    ///
    /// If AT-SPI or D-Bus's daemon isn't installed, or the daemon doesn't
    /// start.
    pub fn accessibility(dir: &Path, session_bus: &str) -> io::Result<Self> {
        let config = find_data_file(ACCESSIBILITY_CONF).ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::NotFound,
                format!(
                    "accessibility needs AT-SPI, whose {ACCESSIBILITY_CONF} is in no data directory"
                ),
            )
        })?;
        let socket = dir.join("accessibility-bus");
        let address = address(&socket);
        Self::start(
            &config,
            &socket,
            &[
                ("DBUS_SESSION_BUS_ADDRESS".as_ref(), session_bus.as_ref()),
                ("AT_SPI_BUS_ADDRESS".as_ref(), address.as_ref()),
            ],
        )
    }

    /// Starts D-Bus's daemon with `config`, listening at `socket`, with
    /// `env` for what it starts, and returns once it listens.
    fn start(config: &Path, socket: &Path, env: &[(&OsStr, &OsStr)]) -> io::Result<Self> {
        let mut command = Command::new("dbus-daemon");
        command
            .arg("--nofork")
            .arg(format!("--config-file={}", config.display()))
            .arg(format!("--address={}", address(socket)))
            .arg("--print-address")
            .envs(env.iter().copied())
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .process_group(0);
        crate::child::dies_with_automation(&mut command);
        let mut daemon = command.spawn().map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                io::Error::new(
                    error.kind(),
                    "the desktop needs D-Bus's daemon, dbus-daemon",
                )
            } else {
                error
            }
        })?;
        // It prints its address once it listens, and closes its output if it
        // fails, which ends the read.
        let mut address = String::new();
        let read = BufReader::new(daemon.stdout.take().expect("its output is piped"))
            .read_line(&mut address);
        let address = address.trim();
        if read.is_err() || address.is_empty() {
            kill(&mut daemon);
            return Err(io::Error::other(format!(
                "D-Bus's daemon did not start with {}",
                config.display()
            )));
        }
        Ok(Self {
            address: address.to_owned(),
            daemon,
        })
    }

    /// The address apps connect to.
    pub fn address(&self) -> &str {
        &self.address
    }
}

impl Drop for Bus {
    fn drop(&mut self) {
        kill(&mut self.daemon);
    }
}

/// Kills the daemon and what it started, in its process group, such as
/// AT-SPI's registry, and reaps the daemon.
fn kill(daemon: &mut Child) {
    let _ = kill_process_group(Pid::from_child(daemon), Signal::KILL);
    let _ = daemon.wait();
}

fn address(socket: &Path) -> String {
    format!("unix:path={}", socket.display())
}

/// The first of the data directories (`XDG_DATA_DIRS`) that has `name`.
fn find_data_file(name: &str) -> Option<PathBuf> {
    let dirs = std::env::var_os("XDG_DATA_DIRS")
        .filter(|dirs| !dirs.is_empty())
        .unwrap_or_else(|| "/usr/local/share:/usr/share".into());
    std::env::split_paths(&dirs)
        .map(|dir| dir.join(name))
        .find(|path| path.is_file())
}

/// Calls the bus's own `method`.
pub async fn bus_call<R>(
    connection: &Connection,
    method: &str,
    body: &(impl serde::Serialize + zbus::wire::DynamicType),
) -> zbus::Result<R>
where
    R: for<'d> serde::Deserialize<'d> + zbus::wire::Type,
{
    connection
        .call_method(
            Some("org.freedesktop.DBus"),
            "/org/freedesktop/DBus",
            Some("org.freedesktop.DBus"),
            method,
            body,
        )
        .await?
        .body()
        .deserialize()
}

/// Waits until each of the connections the app process `pid` started has to
/// the bus has what was sent to it before, as each answers a ping after it.
pub async fn ping_app(connection: &Connection, pid: u32) -> zbus::Result<()> {
    let names: Vec<String> = bus_call(connection, "ListNames", &()).await?;
    for name in names.iter().filter(|name| name.starts_with(':')) {
        let owner_pid: Result<u32, _> =
            bus_call(connection, "GetConnectionUnixProcessID", name).await;
        if owner_pid.is_ok_and(|owner_pid| owner_pid == pid) {
            // A connection that has gone has nothing pending.
            let _ = connection
                .call_method(
                    Some(name.as_str()),
                    "/",
                    Some("org.freedesktop.DBus.Peer"),
                    "Ping",
                    &(),
                )
                .await;
        }
    }
    Ok(())
}
