//! low-memory-monitor: `org.freedesktop.LowMemoryMonitor` on a launch's
//! system bus (bus.rs), which it starts, as a desktop's system has it, which warns the app
//! that memory is low when the `lowMemoryWarning` action says so, and never
//! otherwise. `GLib`'s memory monitor listens to it, or, in a sandbox, to the
//! desktop's portal, which passes its warnings on (portal/).

use std::future::Future;
use std::path::Path;

use zbus::{Connection, interface};

use crate::bus::{Bus, ping_app};
use crate::protocol::MemoryWarningLevel;

const NAME: &str = "org.freedesktop.LowMemoryMonitor";
const PATH: &str = "/org/freedesktop/LowMemoryMonitor";

/// low-memory-monitor on a launch's system bus, which goes with it.
pub struct LowMemoryMonitor {
    connection: Connection,
    bus: Bus,
}

impl LowMemoryMonitor {
    /// Starts the launch's system bus, listening in `dir`, and returns once
    /// it owns low-memory-monitor's name there, which `GLib` looks for as
    /// the app starts.
    ///
    /// # Errors
    ///
    /// If the bus doesn't start, or it can't connect to it.
    pub fn start(dir: &Path) -> Result<Self, String> {
        let bus = Bus::system(dir).map_err(|error| error.to_string())?;
        let connection = zbus::block_on(
            zbus::connection::Builder::address(bus.address())
                .serve_at(PATH, Monitor)
                .name(NAME)
                .build(),
        )
        .map_err(|error| format!("low-memory-monitor could not start: {error}"))?;
        Ok(Self { connection, bus })
    }

    /// The system bus's address, which the app connects to.
    pub fn bus_address(&self) -> &str {
        self.bus.address()
    }

    /// Warns that memory is low, at `level`: done once the app process
    /// `pid` started has the warning.
    pub fn warn(
        &self,
        pid: u32,
        level: MemoryWarningLevel,
    ) -> impl Future<Output = Result<(), String>> + use<> {
        let connection = self.connection.clone();
        async move {
            let warned = async {
                connection
                    .emit_signal(
                        None::<()>,
                        PATH,
                        NAME,
                        "LowMemoryWarning",
                        &(level.value(),),
                    )
                    .await?;
                ping_app(&connection, pid).await
            };
            warned
                .await
                .map_err(|error| format!("low-memory-monitor could not warn the app: {error}"))
        }
    }
}

/// low-memory-monitor's interface, of which apps use only its
/// `LowMemoryWarning` signal.
struct Monitor;

#[interface(name = "org.freedesktop.LowMemoryMonitor", spawn = false)]
impl Monitor {}
