//! A launch: a compositor, listening on a socket in the desktop's directory,
//! the app on it, and the event loop's sources that run them, from `launch`
//! until the app exits or another request ends it. A launch with
//! `accessibility` starts its accessibility bus first, and the app once the
//! bus runs (accessibility/).

use std::cell::RefCell;
use std::ffi::OsString;
use std::io;
use std::os::unix::net::UnixListener;
use std::os::unix::process::ExitStatusExt;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::Duration;

use calloop::channel::{self, Channel, Event};
use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{Interest, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;

use crate::accessibility::tree::Announcement;
use crate::accessibility::{self, Accessibility};
use crate::app::{App, AppCommand, AppEvent};
use crate::compositor::{self, Compositor, WindowMode};
use crate::driver::Driver;
use crate::keys::Keys;
use crate::protocol::{
    self, ErrorCode, Exited, LaunchParams, Launched, Notification, Responder, WindowId,
};
use crate::session_bus::SessionBus;

/// How long the app's window may take to show, unless `launch` says.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(20);
/// How much of the end of its log an error about the app shows.
const LOG_TAIL_LINES: usize = 30;
/// How long the accessibility bus and its registry may take to start.
const BUS_TIMEOUT: Duration = Duration::from_secs(10);

/// A launch's accessibility bus once it runs: the thread that reads it, its
/// address, and the source of its events.
struct Bus {
    accessibility: Accessibility,
    address: String,
    events: RegistrationToken,
}

/// A launch whose accessibility bus is starting, before its app does.
pub struct Starting {
    params: LaunchParams,
    reply: Responder<Launched>,
    accessibility: Accessibility,
    /// The source of the bus's events, which the launch keeps.
    events: RegistrationToken,
    /// The bus's deadline.
    timer: RegistrationToken,
}

/// An app, and the compositor it runs on.
pub struct Launch {
    pub display: Rc<RefCell<Display<Compositor>>>,
    pub compositor: Compositor,
    /// The keys of the seat's keyboard layout.
    pub keys: Keys,
    pub app: App,
    socket: PathBuf,
    /// The launch's own directory, with the app's home and configuration.
    dir: PathBuf,
    /// The `launch` request, until the app's window shows.
    pub pending: Option<Responder<Launched>>,
    /// The `close` request, once the app's windows are asked to close.
    pub closing: Option<Responder<Exited>>,
    /// Whether the app was killed, as it didn't exit once its windows were
    /// closed.
    pub killed: bool,
    /// The surface that had the keyboard's focus when the app's window
    /// showed or the last `focusMoved` was done.
    pub focus_known: Option<WlSurface>,
    /// The event loop's sources for the launch, removed as it ends.
    sources: Vec<RegistrationToken>,
    /// The output's refresh, while one is due.
    pub refresh: Option<RegistrationToken>,
    /// The app's accessibility bus, for a launch with `accessibility`.
    pub accessibility: Option<Accessibility>,
    /// Why the accessibility bus has gone, if it has.
    pub accessibility_failed: Option<String>,
    /// What the app announced since it started, in order.
    pub announcements: Vec<Announcement>,
    /// The windows `windowMapped` has said show.
    pub windows_known: Vec<WindowId>,
    /// The app's session bus, which goes with the launch.
    _session_bus: SessionBus,
}

impl Driver {
    /// Starts a launch, its accessibility bus first if it asks for one, and
    /// keeps `reply` to answer once the app's window shows.
    pub(crate) fn start_launch(&mut self, params: LaunchParams, reply: Responder<Launched>) {
        if params.accessibility != Some(true) {
            self.start_app(&params, reply, None);
            return;
        }
        let (events, bus_events) = channel::channel();
        let accessibility =
            match Accessibility::start(self.desktop.runtime_dir().to_owned(), events) {
                Ok(accessibility) => accessibility,
                Err(error) => {
                    reply.fail(
                        ErrorCode::Internal,
                        format!("the accessibility bus could not start: {error}"),
                    );
                    return;
                }
            };
        let events = self
            .handle
            .insert_source(bus_events, |event, (), driver| {
                if let Event::Msg(event) = event {
                    driver.on_accessibility_event(event);
                }
            })
            .map_err(|error| error.error);
        let timer = self
            .handle
            .insert_source(Timer::from_duration(BUS_TIMEOUT), |_, (), driver| {
                driver.fail_starting(&format!(
                    "the accessibility bus did not start in {} seconds",
                    BUS_TIMEOUT.as_secs()
                ));
                TimeoutAction::Drop
            })
            .map_err(|error| error.error);
        match (events, timer) {
            (Ok(events), Ok(timer)) => {
                self.starting = Some(Starting {
                    params,
                    reply,
                    accessibility,
                    events,
                    timer,
                });
            }
            (events, timer) => {
                for token in [events, timer].into_iter().flatten() {
                    self.handle.remove(token);
                }
                reply.fail(
                    ErrorCode::Internal,
                    "the accessibility bus could not be watched",
                );
            }
        }
    }

    /// Acts on what the accessibility bus says.
    fn on_accessibility_event(&mut self, event: accessibility::Event) {
        match event {
            accessibility::Event::Ready { address } => {
                let Some(starting) = self.starting.take() else {
                    return;
                };
                self.handle.remove(starting.timer);
                let bus = Bus {
                    accessibility: starting.accessibility,
                    address,
                    events: starting.events,
                };
                self.start_app(&starting.params, starting.reply, Some(bus));
            }
            accessibility::Event::Failed(why) => {
                if self.starting.is_some() {
                    self.fail_starting(&why);
                } else if let Some(launch) = &mut self.launch {
                    launch.accessibility_failed = Some(why.clone());
                    self.on_tree(Err(why));
                }
            }
            accessibility::Event::Announced(announcement) => {
                if let Some(launch) = &mut self.launch {
                    launch.announcements.push(announcement.clone());
                    self.notify(&Notification::Announced(announcement));
                }
            }
            accessibility::Event::Tree(tree) => self.on_tree(tree),
        }
    }

    /// Answers `launch` with why its accessibility bus didn't start, and
    /// stops it.
    fn fail_starting(&mut self, why: &str) {
        if let Some(starting) = self.starting.take() {
            self.handle.remove(starting.events);
            self.handle.remove(starting.timer);
            starting.reply.fail(ErrorCode::Accessibility, why);
        }
    }

    /// Starts a compositor and the app on it, on its accessibility bus if it
    /// has one, and keeps `reply` to answer once the app's window shows.
    fn start_app(&mut self, params: &LaunchParams, reply: Responder<Launched>, bus: Option<Bus>) {
        let (display, compositor, keys) = match new_compositor(params) {
            Ok(started) => started,
            Err(error) => {
                reply.fail(ErrorCode::Internal, error);
                self.abandon_bus(bus);
                return;
            }
        };

        self.launches += 1;
        let socket_name = format!("wayland-{}", self.launches);
        let socket = self.desktop.runtime_dir().join(&socket_name);
        let listener = match UnixListener::bind(&socket).and_then(|listener| {
            listener.set_nonblocking(true)?;
            Ok(listener)
        }) {
            Ok(listener) => listener,
            Err(error) => {
                reply.fail(
                    ErrorCode::Io,
                    format!("the compositor could not listen: {error}"),
                );
                self.abandon_bus(bus);
                return;
            }
        };

        let dir = self
            .desktop
            .runtime_dir()
            .join(format!("launch-{}", self.launches));
        let (env, session_bus) = match self.app_env(&dir, params, socket_name, bus.as_ref()) {
            Ok(started) => started,
            Err(error) => {
                let _ = std::fs::remove_file(&socket);
                let _ = std::fs::remove_dir_all(&dir);
                reply.fail(ErrorCode::Desktop, error);
                self.abandon_bus(bus);
                return;
            }
        };
        let (events, app_events) = channel::channel();
        let command = AppCommand {
            argv: &params.argv,
            env: &env,
            cwd: params.cwd.as_deref().map(Path::new),
        };
        let app = match App::spawn(&command, events) {
            Ok(app) => app,
            Err(error) => {
                let _ = std::fs::remove_file(&socket);
                let _ = std::fs::remove_dir_all(&dir);
                reply.fail(
                    ErrorCode::AppExited,
                    format!("the app could not start: {error}"),
                );
                self.abandon_bus(bus);
                return;
            }
        };

        self.log.clear();
        let (accessibility, bus_events) = bus.map(|bus| (bus.accessibility, bus.events)).unzip();
        self.launch = Some(Launch {
            display: Rc::new(RefCell::new(display)),
            compositor,
            keys,
            app,
            socket,
            dir,
            pending: Some(reply),
            closing: None,
            killed: false,
            focus_known: None,
            sources: bus_events.into_iter().collect(),
            refresh: None,
            accessibility,
            accessibility_failed: None,
            _session_bus: session_bus,
            announcements: Vec::new(),
            windows_known: Vec::new(),
        });
        let timeout = params
            .timeout_ms
            .map_or(LAUNCH_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        if let Err(error) = self.watch_launch(listener, app_events, timeout) {
            self.fail_launch(
                ErrorCode::Internal,
                &format!("the launch could not be watched: {error}"),
            );
        }
    }

    /// The environment the app runs with, in `dir`, and the session bus it
    /// is on: the desktop's, with the session bus's address, then the
    /// caller's, then what the compositor, listening on `socket_name`, and
    /// the accessibility bus, if it has one, say.
    fn app_env(
        &mut self,
        dir: &Path,
        params: &LaunchParams,
        socket_name: String,
        bus: Option<&Bus>,
    ) -> Result<(Vec<(OsString, OsString)>, SessionBus), String> {
        let settings = params.settings.clone().unwrap_or_default();
        let mut env: Vec<(OsString, OsString)> = self
            .desktop
            .environment(dir, &settings)?
            .into_iter()
            .map(|(name, value)| (name.into(), value))
            .collect();
        let session_bus = SessionBus::start(dir).map_err(|error| error.to_string())?;
        env.push((
            "DBUS_SESSION_BUS_ADDRESS".into(),
            session_bus.address().into(),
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
        if let Some(bus) = bus {
            env.push(("GTK_A11Y".into(), "atspi".into()));
            env.push(("AT_SPI_BUS_ADDRESS".into(), (&bus.address).into()));
        }
        Ok((env, session_bus))
    }

    /// Stops the accessibility bus of a launch whose app didn't start.
    fn abandon_bus(&mut self, bus: Option<Bus>) {
        if let Some(bus) = bus {
            self.handle.remove(bus.events);
        }
    }

    /// Adds the launch's sources to the event loop: its clients' requests,
    /// its socket, its app's events, and its deadline.
    fn watch_launch(
        &mut self,
        listener: UnixListener,
        app_events: Channel<AppEvent>,
        timeout: Duration,
    ) -> io::Result<()> {
        let Some(launch) = &mut self.launch else {
            return Ok(());
        };
        let poll_fd = launch
            .display
            .borrow_mut()
            .backend()
            .poll_fd()
            .try_clone_to_owned()?;
        let tokens = [
            self.handle
                .insert_source(
                    Generic::new(poll_fd, Interest::READ, Mode::Level),
                    |_, _, driver| {
                        driver.dispatch_clients();
                        Ok(PostAction::Continue)
                    },
                )
                .map_err(|error| error.error),
            self.handle
                .insert_source(
                    Generic::new(listener, Interest::READ, Mode::Level),
                    |_, listener, driver| {
                        driver.accept_clients(listener);
                        Ok(PostAction::Continue)
                    },
                )
                .map_err(|error| error.error),
            self.handle
                .insert_source(app_events, |event, (), driver| {
                    if let Event::Msg(event) = event {
                        driver.on_app_event(event);
                    }
                })
                .map_err(|error| error.error),
            self.handle
                .insert_source(Timer::from_duration(timeout), move |_, (), driver| {
                    driver.on_launch_timeout(timeout);
                    TimeoutAction::Drop
                })
                .map_err(|error| error.error),
        ];
        for token in tokens {
            launch.sources.push(token.map_err(io::Error::other)?);
        }
        Ok(())
    }

    /// Accepts the clients waiting on the compositor's socket.
    fn accept_clients(&mut self, listener: &UnixListener) {
        let Some(launch) = &mut self.launch else {
            return;
        };
        while let Ok((stream, _)) = listener.accept() {
            if let Err(error) = launch
                .compositor
                .display_handle
                .insert_client(stream, compositor::new_client_state())
            {
                eprintln!("rngtk-driver: a client could not connect: {error}");
            }
        }
    }

    /// Lets the compositor handle its clients' requests, then acts on what
    /// they changed.
    fn dispatch_clients(&mut self) {
        let Some(launch) = &mut self.launch else {
            return;
        };
        if let Err(error) = launch
            .display
            .borrow_mut()
            .dispatch_clients(&mut launch.compositor)
        {
            eprintln!("rngtk-driver: the compositor could not dispatch: {error}");
        }
        self.after_compositor_change();
    }

    /// Schedules the output's refresh, once one is due.
    pub(crate) fn schedule_refresh(&mut self) {
        let Some(launch) = &mut self.launch else {
            return;
        };
        if launch.refresh.is_none() && launch.compositor.frame_clock.is_requested() {
            let timer = Timer::from_duration(launch.compositor.frame_clock.until_next_refresh());
            match self
                .handle
                .insert_source(timer, |_, (), driver| driver.refresh())
            {
                Ok(token) => launch.refresh = Some(token),
                Err(error) => eprintln!(
                    "rngtk-driver: the output could not refresh: {}",
                    error.error
                ),
            }
        }
    }

    /// Refreshes the output, and says when it refreshes next, if it does.
    pub(crate) fn refresh(&mut self) -> TimeoutAction {
        let Some(launch) = &mut self.launch else {
            return TimeoutAction::Drop;
        };
        let again = launch.compositor.refresh();
        let _ = launch.display.borrow_mut().flush_clients();
        if again {
            TimeoutAction::ToDuration(launch.compositor.frame_clock.until_next_refresh())
        } else {
            launch.refresh = None;
            self.after_compositor_change();
            TimeoutAction::Drop
        }
    }

    fn on_app_event(&mut self, event: AppEvent) {
        match event {
            AppEvent::Output(bytes) => {
                self.log.append(&bytes);
                self.check_log_waits();
            }
            AppEvent::Exited(status) => {
                let Some(launch) = &mut self.launch else {
                    return;
                };
                if launch.pending.is_some() {
                    self.fail_launch(
                        ErrorCode::AppExited,
                        &format!("the app exited with {status}"),
                    );
                    return;
                }
                let exited = Exited {
                    code: status.code(),
                    signal: status.signal(),
                    killed: launch.killed,
                    errors: self.log.take_errors(true),
                };
                if let Some(reply) = launch.closing.take() {
                    reply.ok(&exited);
                }
                self.end_launch();
                self.notify(&Notification::Exited(exited));
            }
        }
    }

    fn on_launch_timeout(&mut self, timeout: Duration) {
        if self
            .launch
            .as_ref()
            .is_some_and(|launch| launch.pending.is_some())
        {
            self.fail_launch(
                ErrorCode::Timeout,
                &format!(
                    "the app's window did not show in {} seconds",
                    timeout.as_secs_f32()
                ),
            );
        }
    }

    /// Answers `launch` with why it failed, and the end of the app's log, and
    /// ends the launch.
    fn fail_launch(&mut self, code: ErrorCode, reason: &str) {
        let tail = self.log_tail();
        if let Some(reply) = self
            .launch
            .as_mut()
            .and_then(|launch| launch.pending.take())
        {
            let message = if tail.is_empty() {
                reason.to_owned()
            } else {
                format!("{reason}. Its log ends:\n{tail}")
            };
            reply.fail(code, message);
        }
        self.end_launch();
    }

    /// The end of the app's log.
    pub(crate) fn log_tail(&self) -> String {
        self.log.tail(LOG_TAIL_LINES)
    }

    /// Kills the app, if it runs, and stops its compositor and its
    /// accessibility bus.
    pub(crate) fn end_launch(&mut self) {
        if let Some(starting) = self.starting.take() {
            self.handle.remove(starting.events);
            self.handle.remove(starting.timer);
            starting
                .reply
                .fail(ErrorCode::NotRunning, "the launch was stopped");
        }
        let Some(launch) = self.launch.take() else {
            return;
        };
        launch.app.kill();
        self.cancel_queue();
        for token in launch.sources.into_iter().chain(launch.refresh) {
            self.handle.remove(token);
        }
        let _ = std::fs::remove_file(&launch.socket);
        let _ = std::fs::remove_dir_all(&launch.dir);
        self.fail_log_waits();
    }

    /// Sends the compositor's clients what it wrote to them.
    pub(crate) fn flush(&mut self) {
        if let Some(launch) = &mut self.launch {
            let _ = launch.display.borrow_mut().flush_clients();
        }
    }
}

/// A launch's compositor, with its output's size and its windows' mode, and
/// the keys of its seat's keyboard layout.
fn new_compositor(
    params: &LaunchParams,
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
    let mut compositor = Compositor::new(display.handle(), size, mode)?;
    let keys = compositor
        .keymap()
        .ok_or_else(|| "the seat has no keyboard".to_owned())
        .and_then(|keymap| Keys::new(&keymap))?;
    Ok((display, compositor, keys))
}
