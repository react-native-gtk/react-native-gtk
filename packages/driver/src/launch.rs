//! A launch: a compositor, listening on a socket in the desktop's directory,
//! the app on it, and the event loop's sources that run them, from `launch`
//! until the app exits or another request ends it, the app's buses (bus.rs,
//! accessibility/), and the desktop's portal on its session bus (portal/).

use std::ffi::OsString;
use std::io;
use std::os::unix::net::UnixListener;
use std::os::unix::process::ExitStatusExt;
use std::path::{Path, PathBuf};
use std::time::Duration;

use calloop::channel::{self, Channel, Event};
use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{Interest, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;

use crate::accessibility::tree::Announcement;
use crate::accessibility::{self, Accessibility};
use crate::app::{App, AppCommand};
use crate::bus::Bus;
use crate::compositor::{self, Compositor, WindowMode};
use crate::desktop;
use crate::driver::{Driver, PortalAnswer};
use crate::keys::Keys;
use crate::portal::{self, Portal};
use crate::protocol::{self, ErrorCode, Exited, LaunchParams, Launched, Responder};

/// How long the app's window may take to show, unless `launch` says.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(20);
/// How much of the end of its log an error about the app shows.
const LOG_TAIL_LINES: usize = 30;
/// What a launch starts beside its compositor: the app, its buses, and
/// what the compositor listens on.
struct Started {
    listener: UnixListener,
    app: App,
    session_bus: Bus,
    accessibility: Option<(Accessibility, Channel<accessibility::Event>)>,
    portal: Option<(Portal, Channel<portal::Event>)>,
}

/// An app, and the compositor it runs on.
pub struct Launch {
    pub display: Display<Compositor>,
    pub compositor: Compositor,
    /// The keys of the seat's keyboard layout.
    pub keys: Keys,
    pub app: App,
    socket: PathBuf,
    /// The launch's own directory, with the app's home, its configuration
    /// and its buses.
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
    /// The desktop's portal, unless the launch is without `portal`.
    pub portal: Option<Portal>,
    /// Why the portal has gone, if it has.
    pub portal_failed: Option<String>,
    /// The app's session bus, which goes with the launch, after its portal.
    _session_bus: Bus,
}

impl Launch {
    /// The app's home.
    pub fn home(&self) -> PathBuf {
        self.dir.join("home")
    }
}

impl Driver {
    /// Starts a compositor, the app's buses and the app on them, and keeps
    /// `reply` to answer once the app's window shows.
    pub(crate) fn start_launch(&mut self, params: &LaunchParams, reply: Responder<Launched>) {
        let (display, compositor, keys) = match new_compositor(params) {
            Ok(started) => started,
            Err(error) => {
                reply.fail(ErrorCode::Internal, error);
                return;
            }
        };
        self.launches += 1;
        let socket_name = format!("wayland-{}", self.launches);
        let socket = self.desktop.runtime_dir().join(&socket_name);
        let dir = self
            .desktop
            .runtime_dir()
            .join(format!("launch-{}", self.launches));
        let started = match self.start_app(params, &socket, socket_name, &dir) {
            Ok(started) => started,
            Err((code, error)) => {
                let _ = std::fs::remove_file(&socket);
                let _ = std::fs::remove_dir_all(&dir);
                reply.fail(code, error);
                return;
            }
        };

        self.log.clear();
        let (accessibility, accessibility_events) = started.accessibility.unzip();
        let (portal, portal_events) = started.portal.unzip();
        self.launch = Some(Launch {
            display,
            compositor,
            keys,
            app: started.app,
            socket,
            dir,
            pending: Some(reply),
            closing: None,
            killed: false,
            focus_known: None,
            sources: Vec::new(),
            refresh: None,
            accessibility,
            accessibility_failed: None,
            portal,
            portal_failed: None,
            _session_bus: started.session_bus,
            announcements: Vec::new(),
        });
        let timeout = params
            .timeout_ms
            .map_or(LAUNCH_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        if let Err(error) = self.watch_launch(
            started.listener,
            accessibility_events,
            portal_events,
            timeout,
        ) {
            self.fail_launch(
                ErrorCode::Internal,
                &format!("the launch could not be watched: {error}"),
            );
        }
    }

    /// Listens at `socket`, starts the app's buses in `dir`, and the app on
    /// them.
    fn start_app(
        &self,
        params: &LaunchParams,
        socket: &Path,
        socket_name: String,
        dir: &Path,
    ) -> Result<Started, (ErrorCode, String)> {
        let portal = params.portal != Some(false);
        if !portal
            && params
                .settings
                .as_ref()
                .is_some_and(|settings| *settings != protocol::Settings::default())
        {
            return Err((
                ErrorCode::Portal,
                "the desktop's settings reach the app through its portal, and the app was launched without `portal`".to_owned(),
            ));
        }
        let listener = UnixListener::bind(socket)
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
        let mut env: Vec<(OsString, OsString)> =
            desktop::environment(dir, portal, params.languages.as_deref())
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
            let (events, accessibility_events) = channel::channel();
            let accessibility = Accessibility::start(bus, events)
                .map_err(|error| (ErrorCode::Accessibility, error))?;
            env.push(("GTK_A11Y".into(), "atspi".into()));
            env.push(("AT_SPI_BUS_ADDRESS".into(), accessibility.address().into()));
            Some((accessibility, accessibility_events))
        } else {
            None
        };
        let portal = if portal {
            let (events, portal_events) = channel::channel();
            let settings = params.settings.clone().unwrap_or_default();
            let portal = Portal::start(session_bus.address(), settings, events)
                .map_err(|error| (ErrorCode::Portal, error))?;
            Some((portal, portal_events))
        } else {
            None
        };
        let command = AppCommand {
            argv: &params.argv,
            env: &env,
            cwd: params.cwd.as_deref().map(Path::new),
        };
        let app = App::spawn(&command).map_err(|error| {
            (
                ErrorCode::AppExited,
                format!("the app could not start: {error}"),
            )
        })?;
        Ok(Started {
            listener,
            app,
            session_bus,
            accessibility,
            portal,
        })
    }

    /// Acts on what the portal says.
    fn on_portal_event(&mut self, event: portal::Event) {
        match event {
            portal::Event::Failed(why) => {
                if let Some(launch) = &mut self.launch {
                    launch.portal_failed = Some(why.clone());
                }
                self.on_portal_answer(Err(why));
            }
            portal::Event::Shown(shown) => self.on_portal_answer(Ok(PortalAnswer::Shown(shown))),
            portal::Event::Done(done) => self.on_portal_answer(done.map(|()| PortalAnswer::Done)),
        }
    }

    /// Acts on what the accessibility bus says.
    fn on_accessibility_event(&mut self, event: accessibility::Event) {
        match event {
            accessibility::Event::Failed(why) => {
                if let Some(launch) = &mut self.launch {
                    launch.accessibility_failed = Some(why.clone());
                    self.on_tree(Err(why));
                }
            }
            accessibility::Event::Announced(announcement) => {
                if let Some(launch) = &mut self.launch {
                    launch.announcements.push(announcement);
                }
            }
            accessibility::Event::Tree(tree) => self.on_tree(tree),
        }
    }

    /// Adds the launch's sources to the event loop: its clients' requests,
    /// its socket, its app's output and exit, and its deadline.
    fn watch_launch(
        &mut self,
        listener: UnixListener,
        accessibility_events: Option<Channel<accessibility::Event>>,
        portal_events: Option<Channel<portal::Event>>,
        timeout: Duration,
    ) -> io::Result<()> {
        let Some(launch) = &mut self.launch else {
            return Ok(());
        };
        let poll_fd = launch.display.backend().poll_fd().try_clone_to_owned()?;
        let output_fd = launch.app.output_fd().try_clone_to_owned()?;
        let exit_fd = launch.app.exit_fd().try_clone_to_owned()?;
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
                .insert_source(
                    Generic::new(output_fd, Interest::READ, Mode::Level),
                    |_, _, driver| Ok(driver.on_app_output()),
                )
                .map_err(|error| error.error),
            self.handle
                .insert_source(
                    Generic::new(exit_fd, Interest::READ, Mode::Level),
                    |_, _, driver| {
                        driver.on_app_exit();
                        Ok(PostAction::Continue)
                    },
                )
                .map_err(|error| error.error),
            self.handle
                .insert_source(Timer::from_duration(timeout), move |_, (), driver| {
                    driver.on_launch_timeout(timeout);
                    TimeoutAction::Drop
                })
                .map_err(|error| error.error),
        ];
        let accessibility = accessibility_events.map(|events| {
            self.handle
                .insert_source(events, |event, (), driver| {
                    if let Event::Msg(event) = event {
                        driver.on_accessibility_event(event);
                    }
                })
                .map_err(|error| error.error)
        });
        let portal = portal_events.map(|events| {
            self.handle
                .insert_source(events, |event, (), driver| {
                    if let Event::Msg(event) = event {
                        driver.on_portal_event(event);
                    }
                })
                .map_err(|error| error.error)
        });
        for token in tokens.into_iter().chain(accessibility).chain(portal) {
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
        if let Err(error) = launch.display.dispatch_clients(&mut launch.compositor) {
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
        let _ = launch.display.flush_clients();
        if again {
            TimeoutAction::ToDuration(launch.compositor.frame_clock.until_next_refresh())
        } else {
            launch.refresh = None;
            self.after_compositor_change();
            TimeoutAction::Drop
        }
    }

    /// Logs what the app wrote, and stops polling its output once it has
    /// closed.
    fn on_app_output(&mut self) -> PostAction {
        let Some(launch) = &mut self.launch else {
            return PostAction::Remove;
        };
        let output = launch.app.read_output();
        let closed = launch.app.output_closed();
        if !output.is_empty() {
            self.log.append(&output);
            self.check_log_waits();
        }
        if closed {
            PostAction::Remove
        } else {
            PostAction::Continue
        }
    }

    /// Ends the launch once the app has exited, after logging all it wrote,
    /// and answers the `launch` or `close` that waited.
    fn on_app_exit(&mut self) {
        // What it wrote comes before its exit.
        self.on_app_output();
        let Some(launch) = &mut self.launch else {
            return;
        };
        let Some(status) = launch.app.exit_status() else {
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
        let Some(launch) = self.launch.take() else {
            return;
        };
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
            let _ = launch.display.flush_clients();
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
