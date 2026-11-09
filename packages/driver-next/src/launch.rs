//! A launch: a compositor, listening on a socket in the desktop's directory,
//! the app on it, and the event loop's sources that run them, from `launch`
//! until the app exits or another request ends it.

use std::cell::RefCell;
use std::io;
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::Duration;

use calloop::channel::{self, Channel, Event};
use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{Interest, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;

use crate::app::{App, AppCommand, AppEvent};
use crate::compositor::{self, Compositor, WindowMode};
use crate::driver::Driver;
use crate::keys::Keys;
use crate::protocol::{self, ErrorCode, Exited, LaunchParams, Launched, Responder};

/// How long the app's window may take to show, unless `launch` says.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(20);
/// How much of the end of its log an error about the app shows.
const LOG_TAIL_LINES: usize = 30;

/// An app, and the compositor it runs on.
pub struct Launch {
    pub display: Rc<RefCell<Display<Compositor>>>,
    pub compositor: Compositor,
    /// The keys of the seat's keyboard layout.
    pub keys: Keys,
    pub app: App,
    socket: PathBuf,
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
}

impl Driver {
    /// Starts a compositor and the app on it, and keeps `reply` to answer
    /// once the app's window shows.
    pub(crate) fn start_launch(&mut self, params: &LaunchParams, reply: Responder<Launched>) {
        let display = match Display::<Compositor>::new() {
            Ok(display) => display,
            Err(error) => {
                reply.fail(
                    ErrorCode::Internal,
                    format!("the compositor could not start: {error}"),
                );
                return;
            }
        };
        let mode = match params.window {
            protocol::WindowMode::Fullscreen => WindowMode::Fullscreen,
            protocol::WindowMode::Windowed => WindowMode::Windowed,
        };
        let size = (
            i32::from(params.output.width),
            i32::from(params.output.height),
        )
            .into();
        let mut compositor = match Compositor::new(display.handle(), size, mode) {
            Ok(compositor) => compositor,
            Err(error) => {
                reply.fail(ErrorCode::Internal, error);
                return;
            }
        };
        let keys = match compositor
            .keymap()
            .ok_or_else(|| "the seat has no keyboard".to_owned())
            .and_then(|keymap| Keys::new(&keymap))
        {
            Ok(keys) => keys,
            Err(error) => {
                reply.fail(ErrorCode::Internal, error);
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
                return;
            }
        };

        let (events, app_events) = channel::channel();
        let command = AppCommand {
            argv: &params.argv,
            env: &params.env,
            cwd: params.cwd.as_deref().map(Path::new),
        };
        let app = match App::spawn(
            &command,
            &[
                ("XDG_RUNTIME_DIR", self.desktop.runtime_dir()),
                ("WAYLAND_DISPLAY", Path::new(&socket_name)),
            ],
            events,
        ) {
            Ok(app) => app,
            Err(error) => {
                let _ = std::fs::remove_file(&socket);
                reply.fail(
                    ErrorCode::AppExited,
                    format!("the app could not start: {error}"),
                );
                return;
            }
        };

        self.log.clear();
        self.launch = Some(Launch {
            display: Rc::new(RefCell::new(display)),
            compositor,
            keys,
            app,
            socket,
            pending: Some(reply),
            closing: None,
            killed: false,
            focus_known: None,
            sources: Vec::new(),
            refresh: None,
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
            AppEvent::Output(bytes) => self.log.extend_from_slice(&bytes),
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
                if let Some(reply) = launch.closing.take() {
                    use std::os::unix::process::ExitStatusExt;
                    reply.ok(&Exited {
                        code: status.code(),
                        signal: status.signal(),
                        killed: launch.killed,
                    });
                }
                self.end_launch();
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
        let log = String::from_utf8_lossy(&self.log);
        let lines: Vec<&str> = log.trim_end().lines().collect();
        lines[lines.len().saturating_sub(LOG_TAIL_LINES)..].join("\n")
    }

    /// Kills the app, if it runs, and stops its compositor.
    pub(crate) fn end_launch(&mut self) {
        let Some(launch) = self.launch.take() else {
            return;
        };
        launch.app.kill();
        self.cancel_queue();
        for token in launch.sources.into_iter().chain(launch.refresh) {
            self.handle.remove(token);
        }
        let _ = std::fs::remove_file(&launch.socket);
    }

    /// Sends the compositor's clients what it wrote to them.
    pub(crate) fn flush(&mut self) {
        if let Some(launch) = &mut self.launch {
            let _ = launch.display.borrow_mut().flush_clients();
        }
    }
}
