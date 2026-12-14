//! A launch: a compositor, listening on a socket in the desktop's directory,
//! the app on it, the app's buses (bus.rs, accessibility/), the desktop's
//! portal on its session bus (portal/), low-memory-monitor on its system bus
//! (`low_memory.rs`), and the event loop's sources that run them, from
//! `launch` until the app exits or another request ends it.
//! Dropped, it removes its sources, kills the app, and stops its buses.
//! For a launch with `profile`, it starts the app's profiler too
//! (profiler/), whose marks outlive it.

use std::ffi::OsString;
use std::io;
use std::os::fd::{AsFd, AsRawFd, OwnedFd};
use std::os::unix::net::UnixListener;
use std::os::unix::process::ExitStatusExt;
use std::path::{Path, PathBuf};
use std::process::ExitStatus;

use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{Interest, LoopHandle, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;

use crate::accessibility::Accessibility;
use crate::app::{App, AppCommand};
use crate::automation::Automation;
use crate::bus::Bus;
use crate::compositor::{self, Compositor, WindowMode};
use crate::desktop;
use crate::keys::Keys;
use crate::low_memory::LowMemoryMonitor;
use crate::portal::Portal;
use crate::profiler::Profiler;
use crate::protocol::{self, ErrorCode, Exited, Failure, LaunchParams, Launched};

/// How much of the end of its log an error about the app shows.
const LOG_TAIL_LINES: usize = 30;

/// An app, and the compositor it runs on.
pub struct Launch {
    /// The app, first, so it is killed before what it runs on goes.
    pub app: App,
    /// When the app was started, on the monotonic clock, in nanoseconds.
    pub spawned_ns: i64,
    /// Which launch it is, from the automation tool's start.
    pub number: u32,
    pub display: Display<Compositor>,
    pub compositor: Compositor,
    /// The keys of the seat's keyboard layout.
    pub keys: Keys,
    /// Whether the app was killed, as it didn't exit once its windows were
    /// closed.
    pub killed: bool,
    /// The surface that had the keyboard's focus when the app's window
    /// showed or the last `focusMoved` was done.
    pub focus_known: Option<WlSurface>,
    /// The app's accessibility bus, for a launch with `accessibility`.
    pub accessibility: Option<Accessibility>,
    /// The desktop's portal, unless the launch is without `portal`.
    pub portal: Option<Portal>,
    /// low-memory-monitor, with the app's system bus.
    pub low_memory: LowMemoryMonitor,
    /// The event loop's sources for the launch, and the output's refresh,
    /// while one is due.
    handle: LoopHandle<'static, Automation>,
    sources: Vec<RegistrationToken>,
    refresh: Option<RegistrationToken>,
    /// The app's session bus, which goes after its portal.
    _session_bus: Bus,
    /// Its socket and directory, which go last.
    files: Files,
}

/// How the last launch's app exited.
pub struct AppExit {
    pub launch: u32,
    pub status: ExitStatus,
    pub exited: Exited,
}

/// A launch's compositor's socket, and its own directory, with the app's
/// home, its configuration and its buses: removed once the launch goes.
struct Files {
    socket: PathBuf,
    dir: PathBuf,
}

impl Drop for Files {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.socket);
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

/// What a launch starts beside its compositor: the app, its buses, and
/// what the compositor listens on.
struct Started {
    listener: UnixListener,
    app: App,
    spawned_ns: i64,
    profiler: Option<Profiler>,
    session_bus: Bus,
    accessibility: Option<Accessibility>,
    portal: Option<Portal>,
    low_memory: LowMemoryMonitor,
}

impl Launch {
    /// The app's home.
    pub fn home(&self) -> PathBuf {
        self.files.dir.join("home")
    }

    /// The app's pid, and when it was started, once it is ready: an app
    /// that says when it is, once it has drawn its first views, as a
    /// development build does; any other, once its main window shows with
    /// the focus. Knows the keyboard's focus then.
    pub fn ready(&mut self) -> Option<Launched> {
        let driven = &self.compositor.driven;
        let ready = !driven.is_bound() || driven.ready;
        if !ready || self.compositor.focused_main_window().is_none() {
            return None;
        }
        self.focus_known = self.compositor.keyboard_focus();
        #[allow(clippy::cast_precision_loss)]
        Some(Launched {
            pid: self.app.pid(),
            spawned_us: self.spawned_ns as f64 / 1000.0,
        })
    }

    /// The app's accessibility bus, if it has one.
    pub fn accessibility(&self) -> Result<&Accessibility, Failure> {
        self.accessibility.as_ref().ok_or_else(|| {
            (
                ErrorCode::Accessibility,
                "the app was launched without `accessibility`".to_owned(),
            )
        })
    }

    /// Why the accessibility bus didn't answer, as it has gone.
    pub fn accessibility_gone(&self) -> Failure {
        let why = self.accessibility.as_ref().and_then(Accessibility::failure);
        (
            ErrorCode::Accessibility,
            why.unwrap_or_else(|| "the accessibility bus has gone".to_owned()),
        )
    }

    /// The desktop's portal, if the app has one.
    pub fn portal(&self) -> Result<&Portal, Failure> {
        self.portal.as_ref().ok_or_else(|| {
            (
                ErrorCode::Portal,
                "the app was launched without `portal`".to_owned(),
            )
        })
    }

    /// Why the portal didn't answer, as it has gone.
    pub fn portal_gone(&self) -> Failure {
        let why = self.portal.as_ref().and_then(Portal::failure);
        (
            ErrorCode::Portal,
            why.unwrap_or_else(|| "the desktop's portal has gone".to_owned()),
        )
    }

    /// Adds the launch's sources to the event loop: its clients' requests,
    /// its socket, and its app's output and exit.
    fn watch(&mut self, listener: UnixListener) -> io::Result<()> {
        let poll_fd = self.display.backend().poll_fd().try_clone_to_owned()?;
        let output_fd = self.app.output_fd().try_clone_to_owned()?;
        let exit_fd = self.app.exit_fd().try_clone_to_owned()?;
        self.sources.push(inserted(self.handle.insert_source(
            Generic::new(poll_fd, Interest::READ, Mode::Level),
            |_, _, automation| {
                automation.dispatch_clients();
                Ok(PostAction::Continue)
            },
        ))?);
        self.sources.push(inserted(self.handle.insert_source(
            Generic::new(listener, Interest::READ, Mode::Level),
            |_, listener, automation| {
                automation.accept_clients(listener);
                Ok(PostAction::Continue)
            },
        ))?);
        self.sources.push(inserted(self.handle.insert_source(
            Generic::new(output_fd, Interest::READ, Mode::Level),
            |_, _, automation| Ok(automation.on_app_output()),
        ))?);
        self.sources.push(inserted(self.handle.insert_source(
            Generic::new(exit_fd, Interest::READ, Mode::Level),
            |_, _, automation| {
                automation.on_app_exit();
                Ok(PostAction::Continue)
            },
        ))?);
        Ok(())
    }
}

impl Drop for Launch {
    fn drop(&mut self) {
        for token in self.sources.drain(..).chain(self.refresh.take()) {
            self.handle.remove(token);
        }
    }
}

impl Automation {
    /// Starts a compositor, the app's buses and the app on them, as the
    /// automation tool's launch, and returns its number.
    pub(crate) fn start_launch(&self, params: &LaunchParams) -> Result<u32, Failure> {
        let scale = match params.output.scale {
            None | Some(1) => 1,
            Some(2) => 2,
            Some(other) => {
                return Err((
                    ErrorCode::InvalidRequest,
                    format!("the output's scale is 1 or 2, not {other}"),
                ));
            }
        };
        let (display, compositor, keys) =
            new_compositor(params, scale).map_err(|error| (ErrorCode::Internal, error))?;
        let number = self.launches.get() + 1;
        self.launches.set(number);
        // The last launch's marks go, whether or not this one starts.
        self.profiler.borrow_mut().take();
        let socket_name = format!("wayland-{number}");
        let files = Files {
            socket: self.desktop.runtime_dir().join(&socket_name),
            dir: self.desktop.runtime_dir().join(format!("launch-{number}")),
        };
        let started = self.start_app(params, &files, socket_name)?;
        self.log.borrow_mut().clear();
        let mut launch = Launch {
            app: started.app,
            spawned_ns: started.spawned_ns,
            number,
            display,
            compositor,
            keys,
            killed: false,
            focus_known: None,
            accessibility: started.accessibility,
            portal: started.portal,
            low_memory: started.low_memory,
            handle: self.handle.clone(),
            sources: Vec::new(),
            refresh: None,
            _session_bus: started.session_bus,
            files,
        };
        launch.watch(started.listener).map_err(|error| {
            (
                ErrorCode::Internal,
                format!("the launch could not be watched: {error}"),
            )
        })?;
        *self.launch.borrow_mut() = Some(launch);
        // The last launch's profiler goes with its marks.
        *self.profiler.borrow_mut() = started.profiler;
        Ok(number)
    }

    /// Listens at the launch's socket, starts the app's buses in its
    /// directory, and the app on them.
    fn start_app(
        &self,
        params: &LaunchParams,
        files: &Files,
        socket_name: String,
    ) -> Result<Started, Failure> {
        let portal = has_portal(params)?;
        let listener = UnixListener::bind(&files.socket)
            .and_then(|listener| {
                listener.set_nonblocking(true)?;
                Ok(listener)
            })
            .map_err(|error| {
                (
                    ErrorCode::Io,
                    format!("the compositor could not listen: {error}"),
                )
            })?;
        let dir = &files.dir;
        let mut env: Vec<(OsString, OsString)> = desktop::environment(
            dir,
            portal,
            params.languages.as_deref(),
            params.window_shadows != Some(false),
        )
        .map_err(|error| (ErrorCode::Desktop, error))?
        .into_iter()
        .map(|(name, value)| (name.into(), value))
        .collect();
        let session_bus =
            Bus::session(dir, portal).map_err(|error| (ErrorCode::Desktop, error.to_string()))?;
        env.push((
            "DBUS_SESSION_BUS_ADDRESS".into(),
            session_bus.address().into(),
        ));
        let low_memory =
            LowMemoryMonitor::start(dir).map_err(|error| (ErrorCode::Desktop, error))?;
        env.push((
            "DBUS_SYSTEM_BUS_ADDRESS".into(),
            low_memory.bus_address().into(),
        ));
        for name in params.inherit.iter().flatten() {
            if let Some(value) = std::env::var_os(name) {
                env.push((name.into(), value));
            }
        }
        env.extend(
            params
                .env
                .iter()
                .map(|(name, value)| (name.into(), value.into())),
        );
        env.push(("XDG_RUNTIME_DIR".into(), self.desktop.runtime_dir().into()));
        env.push(("WAYLAND_DISPLAY".into(), socket_name.into()));
        let accessibility = if params.accessibility == Some(true) {
            let bus = Bus::accessibility(dir, session_bus.address())
                .map_err(|error| (ErrorCode::Accessibility, error.to_string()))?;
            let accessibility =
                Accessibility::start(bus).map_err(|error| (ErrorCode::Accessibility, error))?;
            env.push(("GTK_A11Y".into(), "atspi".into()));
            env.push(("AT_SPI_BUS_ADDRESS".into(), accessibility.address().into()));
            Some(accessibility)
        } else {
            None
        };
        let portal = if portal {
            let settings = params.settings.clone().unwrap_or_default();
            Some(
                Portal::start(session_bus.address(), settings)
                    .map_err(|error| (ErrorCode::Portal, error))?,
            )
        } else {
            None
        };
        let profiler = if params.profile == Some(true) {
            Some(start_profiler(&mut env)?)
        } else {
            None
        };
        let command = AppCommand {
            argv: &params.argv,
            env: &env,
            cwd: params.cwd.as_deref().map(Path::new),
            inherited_fd: profiler.as_ref().map(|(_, app_end)| app_end.as_fd()),
        };
        let spawned_ns = monotonic_ns();
        let app = App::spawn(&command).map_err(|error| {
            (
                ErrorCode::AppExited,
                format!("the app could not start: {error}"),
            )
        })?;
        // The app's end is the app's alone now.
        let profiler = profiler.map(|(profiler, _)| profiler);
        Ok(Started {
            listener,
            app,
            spawned_ns,
            profiler,
            session_bus,
            accessibility,
            portal,
            low_memory,
        })
    }

    /// Accepts the clients waiting on the compositor's socket.
    fn accept_clients(&self, listener: &UnixListener) {
        let mut launch = self.launch.borrow_mut();
        let Some(launch) = launch.as_mut() else {
            return;
        };
        while let Ok((stream, _)) = listener.accept() {
            if let Err(error) = launch
                .compositor
                .display_handle
                .insert_client(stream, compositor::new_client_state())
            {
                eprintln!("rngtk-automation: a client could not connect: {error}");
            }
        }
    }

    /// Lets the compositor handle its clients' requests, then acts on what
    /// they changed.
    fn dispatch_clients(&self) {
        if let Some(launch) = self.launch.borrow_mut().as_mut()
            && let Err(error) = launch.display.dispatch_clients(&mut launch.compositor)
        {
            eprintln!("rngtk-automation: the compositor could not dispatch: {error}");
        }
        self.after_compositor_change();
    }

    /// Schedules the output's refresh, once one is due, and wakes the
    /// requests that wait for a change.
    fn after_compositor_change(&self) {
        if let Some(launch) = self.launch.borrow_mut().as_mut()
            && launch.refresh.is_none()
            && launch.compositor.frame_clock.is_requested()
        {
            let timer = Timer::from_duration(launch.compositor.frame_clock.until_next_refresh());
            match self
                .handle
                .insert_source(timer, |_, (), automation| automation.refresh())
            {
                Ok(token) => launch.refresh = Some(token),
                Err(error) => eprintln!(
                    "rngtk-automation: the output could not refresh: {}",
                    error.error
                ),
            }
        }
        self.changes.changed();
    }

    /// Refreshes the output, and says when it refreshes next, if it does.
    fn refresh(&self) -> TimeoutAction {
        {
            let mut launch = self.launch.borrow_mut();
            let Some(launch) = launch.as_mut() else {
                return TimeoutAction::Drop;
            };
            // What the output shows at this refresh, before the commits that
            // waited for it, which show at the next.
            if let Some(mut recording) = self.recording_of(launch) {
                recording.on_refresh(&launch.compositor);
            }
            let again = launch.compositor.refresh();
            let _ = launch.display.flush_clients();
            if again {
                return TimeoutAction::ToDuration(
                    launch.compositor.frame_clock.until_next_refresh(),
                );
            }
            launch.refresh = None;
        }
        self.after_compositor_change();
        TimeoutAction::Drop
    }

    /// Logs what the app wrote, and stops polling its output once it has
    /// closed.
    fn on_app_output(&self) -> PostAction {
        let (output, closed) = {
            let mut launch = self.launch.borrow_mut();
            let Some(launch) = launch.as_mut() else {
                return PostAction::Remove;
            };
            (launch.app.read_output(), launch.app.output_closed())
        };
        if !output.is_empty() {
            self.log.borrow_mut().append(&output);
            self.changes.changed();
        }
        if closed {
            PostAction::Remove
        } else {
            PostAction::Continue
        }
    }

    /// Ends the launch once the app has exited, after logging all it wrote,
    /// and says how it exited.
    fn on_app_exit(&self) {
        // What it wrote comes before its exit.
        self.on_app_output();
        let (launch, status, killed) = {
            let mut launch = self.launch.borrow_mut();
            let Some(launch) = launch.as_mut() else {
                return;
            };
            let Some(status) = launch.app.exit_status() else {
                return;
            };
            (launch.number, status, launch.killed)
        };
        let errors = self.log.borrow_mut().take_errors(true);
        *self.exit.borrow_mut() = Some(AppExit {
            launch,
            status,
            exited: Exited {
                code: status.code(),
                signal: status.signal(),
                killed,
                errors,
            },
        });
        self.end_launch();
    }

    /// Why `launch` failed, with the end of the app's log.
    pub(crate) fn launch_failed(&self, code: ErrorCode, reason: &str) -> Failure {
        let tail = self.log.borrow().tail(LOG_TAIL_LINES);
        if tail.is_empty() {
            (code, reason.to_owned())
        } else {
            (code, format!("{reason}. Its log ends:\n{tail}"))
        }
    }

    /// Ends the launch, if any, and its recording's video with it, and wakes
    /// the requests that wait on it.
    pub(crate) fn end_launch(&self) {
        let ended = self.launch.borrow_mut().take();
        if let Some(ended) = ended {
            if let Some(mut recording) = self.recording_of(&ended) {
                recording.on_launch_end(&ended.compositor);
            }
            drop(ended);
            // Its last marks, now that the app has gone.
            if let Some(profiler) = self.profiler.borrow_mut().as_mut() {
                profiler.stop();
            }
            self.changes.changed();
        }
    }

    /// Sends the compositor's clients what it wrote to them.
    pub(crate) fn flush(&self) {
        if let Some(launch) = self.launch.borrow_mut().as_mut() {
            let _ = launch.display.flush_clients();
        }
    }
}

/// Starts the app's profiler, and adds the socket's end the app asks it on
/// to the app's environment.
fn start_profiler(env: &mut Vec<(OsString, OsString)>) -> Result<(Profiler, OwnedFd), Failure> {
    let (profiler, app_end) = Profiler::start().map_err(|error| {
        (
            ErrorCode::Internal,
            format!("the app's profiler could not start: {error}"),
        )
    })?;
    env.push((
        "SYSPROF_CONTROL_FD".into(),
        app_end.as_raw_fd().to_string().into(),
    ));
    Ok((profiler, app_end))
}

/// The monotonic clock, now, in nanoseconds, as GDK's frame clock and
/// sysprof's marks read it.
fn monotonic_ns() -> i64 {
    let now = rustix::time::clock_gettime(rustix::time::ClockId::Monotonic);
    now.tv_sec * 1_000_000_000 + now.tv_nsec
}

/// The token of a source inserted on the event loop.
fn inserted<S>(
    token: Result<RegistrationToken, calloop::InsertError<S>>,
) -> io::Result<RegistrationToken> {
    token.map_err(|error| io::Error::other(error.error))
}

/// A launch's compositor, with its output's size, at `scale`, and its
/// windows' mode, and the keys of its seat's keyboard layout.
fn new_compositor(
    params: &LaunchParams,
    scale: i32,
) -> Result<(Display<Compositor>, Compositor, Keys), String> {
    let display = Display::<Compositor>::new()
        .map_err(|error| format!("the compositor could not start: {error}"))?;
    let mode = match params.window {
        protocol::WindowMode::Fullscreen => WindowMode::Fullscreen,
        protocol::WindowMode::Windowed => WindowMode::Windowed,
    };
    let size = (
        i32::from(params.output.width),
        i32::from(params.output.height),
    )
        .into();
    let mut compositor = Compositor::new(display.handle(), size, scale, mode)?;
    let keys = compositor
        .keymap()
        .ok_or_else(|| "the seat has no keyboard".to_owned())
        .and_then(|keymap| Keys::new(&keymap))?;
    Ok((display, compositor, keys))
}

/// Whether the launch has the desktop's portal, unless it is without one
/// and needs it.
fn has_portal(params: &LaunchParams) -> Result<bool, Failure> {
    if params.portal != Some(false) {
        return Ok(true);
    }
    if params
        .settings
        .as_ref()
        .is_some_and(|settings| *settings != protocol::Settings::default())
    {
        return Err((
            ErrorCode::Portal,
            "the desktop's settings reach the app through its portal, and the app was launched without `portal`".to_owned(),
        ));
    }
    if params.dbus_activate.is_some() {
        return Err((
            ErrorCode::Portal,
            "the desktop's portal activates the app, and the app was launched without `portal`"
                .to_owned(),
        ));
    }
    Ok(false)
}
