//! Serves the protocol (protocol.rs) on standard input and output, for the
//! program that started the driver, such as the tests' harness: it reads a
//! request from each line, on a thread of its own, answers it on the event
//! loop, and writes each reply as a line. It stops on `shutdown`, or once its
//! input ends, as when that program has gone.
//!
//! The event loop also runs the launch, if any: its compositor, listening on
//! a socket in the desktop's directory, the app on it, and the output's
//! refreshes.

use std::cell::RefCell;
use std::io::{self, BufRead, Write};
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::thread;
use std::time::Duration;

use calloop::channel::{self, Channel, Event};
use calloop::generic::Generic;
use calloop::timer::{TimeoutAction, Timer};
use calloop::{EventLoop, Interest, LoopHandle, LoopSignal, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;

use crate::app::{App, AppCommand, AppEvent};
use crate::compositor::{self, Area, CaptureError, Compositor, WindowMode};
use crate::desktop::Desktop;
use crate::protocol::{
    self, Empty, ErrorCode, Handler, LaunchParams, Launched, LogText, LogsParams, Reply, ReplySink,
    Responder, ScreenshotArea, ScreenshotParams, WindowGeometry,
};

/// How long the app's window may take to show, unless `launch` says.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(20);
/// How much of the end of its log an error about the app shows.
const LOG_TAIL_LINES: usize = 30;

/// The driver, which answers the requests.
struct Driver {
    signal: LoopSignal,
    handle: LoopHandle<'static, Driver>,
    desktop: Desktop,
    launch: Option<Launch>,
    /// The last launch's app's log, which outlives its launch.
    log: Vec<u8>,
    /// How many launches there were, which names their sockets.
    launches: u32,
}

/// An app, and the compositor it runs on.
struct Launch {
    display: Rc<RefCell<Display<Compositor>>>,
    compositor: Compositor,
    app: App,
    socket: PathBuf,
    /// The `launch` request, until the app's window shows.
    pending: Option<Responder<Launched>>,
    /// The event loop's sources for the launch, removed as it ends.
    sources: Vec<RegistrationToken>,
    /// The output's refresh, while one is due.
    refresh: Option<RegistrationToken>,
}

impl Handler for Driver {
    fn launch(&mut self, params: LaunchParams, reply: Responder<Launched>) {
        if self.launch.is_some() {
            reply.fail(ErrorCode::Busy, "an app runs already");
            return;
        }
        self.start_launch(&params, reply);
    }

    fn screenshot(&mut self, params: ScreenshotParams, reply: Responder<Empty>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let area = match params.area {
            ScreenshotArea::Window => Area::Window,
            ScreenshotArea::Screen => Area::Screen,
        };
        match compositor::capture(&launch.compositor, area) {
            Ok(image) => match crate::png::save(&image, Path::new(&params.file)) {
                Ok(()) => reply.ok(&Empty {}),
                Err(error) => reply.fail(ErrorCode::Io, format!("{}: {error}", params.file)),
            },
            Err(CaptureError::NoWindow) => reply.fail(ErrorCode::NoWindow, "the app has no window"),
            Err(CaptureError::Unsupported(why)) => reply.fail(ErrorCode::UnsupportedSurface, why),
        }
    }

    fn window(&mut self, _params: Empty, reply: Responder<WindowGeometry>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let geometry = launch
            .compositor
            .app_window()
            .and_then(|window| launch.compositor.space.element_geometry(window));
        match geometry {
            Some(geometry) => reply.ok(&WindowGeometry {
                x: geometry.loc.x,
                y: geometry.loc.y,
                width: geometry.size.w,
                height: geometry.size.h,
            }),
            None => reply.fail(ErrorCode::NoWindow, "the app has no window"),
        }
    }

    fn logs(&mut self, params: LogsParams, reply: Responder<LogText>) {
        let from = usize::try_from(params.from)
            .unwrap_or(usize::MAX)
            .min(self.log.len());
        reply.ok(&LogText {
            text: String::from_utf8_lossy(&self.log[from..]).into_owned(),
            end: u32::try_from(self.log.len()).unwrap_or(u32::MAX),
        });
    }

    fn shutdown(&mut self, _params: Empty, reply: Responder<Empty>) {
        self.end_launch();
        reply.ok(&Empty {});
        self.signal.stop();
    }
}

impl Driver {
    /// Starts a compositor and the app on it, and keeps `reply` to answer
    /// once the app's window shows.
    fn start_launch(&mut self, params: &LaunchParams, reply: Responder<Launched>) {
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
        let compositor = match Compositor::new(display.handle(), size, mode) {
            Ok(compositor) => compositor,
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
            app,
            socket,
            pending: Some(reply),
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

    /// Answers `launch` once the app's window shows, and schedules the
    /// output's refresh once one is due.
    fn after_compositor_change(&mut self) {
        let Some(launch) = &mut self.launch else {
            return;
        };
        if launch.pending.is_some() && launch.compositor.focused_app_window().is_some() {
            let pid = launch.app.pid();
            if let Some(reply) = launch.pending.take() {
                reply.ok(&Launched { pid });
            }
        }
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
    fn refresh(&mut self) -> TimeoutAction {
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
                if self
                    .launch
                    .as_ref()
                    .is_some_and(|launch| launch.pending.is_some())
                {
                    self.fail_launch(
                        ErrorCode::AppExited,
                        &format!("the app exited with {status}"),
                    );
                } else {
                    self.end_launch();
                }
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
    fn log_tail(&self) -> String {
        let log = String::from_utf8_lossy(&self.log);
        let lines: Vec<&str> = log.trim_end().lines().collect();
        lines[lines.len().saturating_sub(LOG_TAIL_LINES)..].join("\n")
    }

    /// Kills the app, if it runs, and stops its compositor.
    fn end_launch(&mut self) {
        let Some(launch) = self.launch.take() else {
            return;
        };
        launch.app.kill();
        for token in launch.sources.into_iter().chain(launch.refresh) {
            self.handle.remove(token);
        }
        let _ = std::fs::remove_file(&launch.socket);
    }

    /// Sends the compositor's clients what it wrote to them.
    fn flush(&mut self) {
        if let Some(launch) = &mut self.launch {
            let _ = launch.display.borrow_mut().flush_clients();
        }
    }
}

/// Serves the protocol on standard input and output, until `shutdown` or the
/// end of the input.
///
/// # Errors
///
/// If the event loop or the desktop can't start.
pub fn serve_stdio() -> io::Result<()> {
    let mut event_loop: EventLoop<'static, Driver> =
        EventLoop::try_new().map_err(io::Error::other)?;
    let mut driver = Driver {
        signal: event_loop.get_signal(),
        handle: event_loop.handle(),
        desktop: Desktop::new()?,
        launch: None,
        log: Vec::new(),
        launches: 0,
    };
    let sink: ReplySink = Rc::new(write_reply);
    event_loop
        .handle()
        .insert_source(read_lines(), move |event, (), driver| match event {
            Event::Msg(line) => match protocol::parse_request(&line) {
                Ok(request) => protocol::dispatch(driver, request, &sink),
                Err(reply) => sink(&reply),
            },
            Event::Closed => {
                driver.end_launch();
                driver.signal.stop();
            }
        })
        .map_err(|error| io::Error::other(error.error))?;
    let result = event_loop
        .run(None, &mut driver, Driver::flush)
        .map_err(io::Error::other);
    driver.end_launch();
    result
}

/// Standard input's lines, read on a thread of its own. The channel closes
/// once the input ends.
fn read_lines() -> Channel<String> {
    let (sender, channel) = channel::channel();
    thread::spawn(move || {
        for line in io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            if line.trim().is_empty() {
                continue;
            }
            if sender.send(line).is_err() {
                break;
            }
        }
    });
    channel
}

/// Writes a reply to standard output, as a line.
fn write_reply(reply: &Reply) {
    let mut stdout = io::stdout().lock();
    let written = serde_json::to_writer(&mut stdout, reply)
        .map_err(io::Error::from)
        .and_then(|()| stdout.write_all(b"\n"))
        .and_then(|()| stdout.flush());
    // The program reading the replies has gone; the input ends with it.
    if let Err(error) = written {
        eprintln!("rngtk-driver: a reply could not be written: {error}");
    }
}
