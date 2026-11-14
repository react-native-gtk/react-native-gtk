//! The driver: what answers the protocol's requests (protocol.rs), on the
//! event loop, with the launch, if any (launch.rs).
//!
//! The requests about what the app shows and what is done to it (`act`,
//! `screenshot`, `window`, `windows`, `cursor`) run one after the other, in
//! the order they came, as a person acts and then looks: an `act` that waits,
//! for time, for a gesture's next point or for the keyboard's focus to move,
//! holds back those after it. `logs` and `shutdown` answer at once.

use std::collections::VecDeque;
use std::path::Path;
use std::time::Duration;

use calloop::timer::{TimeoutAction, Timer};
use calloop::{LoopHandle, LoopSignal, RegistrationToken};

use smithay::desktop::Window;

use crate::actions;
use crate::compositor::{self, Area, CaptureError, Compositor};
use crate::desktop::Desktop;
use crate::gestures::{self, Timed};
use crate::launch::Launch;
use crate::protocol::{
    ActParams, Action, CloseParams, Cursor, Empty, ErrorCode, Exited, Handler, LaunchParams,
    Launched, LogText, LogsParams, Responder, Screenshot, ScreenshotArea, ScreenshotParams,
    SettleParams, Settlement, Space, WindowGeometry, WindowId, WindowInfo, WindowParams, Windows,
};
use crate::settle::Settling;

/// How long `focusMoved` waits for the keyboard's focus to move.
const FOCUS_MOVE_TIMEOUT: Duration = Duration::from_secs(20);
/// How long `close` waits for the app to exit, unless it says.
const CLOSE_TIMEOUT: Duration = Duration::from_secs(10);

/// The driver, which answers the requests.
pub struct Driver {
    pub(crate) signal: LoopSignal,
    pub(crate) handle: LoopHandle<'static, Driver>,
    pub(crate) desktop: Desktop,
    pub(crate) launch: Option<Launch>,
    /// The last launch's app's log, which outlives its launch.
    pub(crate) log: Vec<u8>,
    /// How many launches there were, which names their sockets.
    pub(crate) launches: u32,
    /// The requests that run in order, the first running.
    queue: VecDeque<Ordered>,
    /// What the first request waits for, if anything.
    waiting: Option<Waiting>,
    /// The settling the first request waits for, while it lasts.
    pub(crate) settling: Option<Settling>,
    /// How the last settling ended, for the first request, which settles
    /// before it runs.
    settled: Option<Settlement>,
}

/// A request that runs in order.
enum Ordered {
    Act {
        steps: VecDeque<Step>,
        space: Space,
        window: Option<WindowId>,
        reply: Responder<Empty>,
    },
    Settle(SettleParams, Responder<Settlement>),
    Screenshot(ScreenshotParams, Responder<Screenshot>),
    Window(WindowParams, Responder<WindowGeometry>),
    Windows(SettleParams, Responder<Windows>),
    Cursor(Responder<Cursor>),
    Close(CloseParams, Responder<Exited>),
}

/// What an `act` has left to do.
enum Step {
    /// An action as `act` gave it, done once it is reached.
    Action(Action),
    /// An action a gesture is made of, done at its time on the monotonic
    /// clock.
    At(Duration, Action),
}

/// What the first request waits for, with the timer that ends the wait.
enum Waiting {
    Time(RegistrationToken),
    FocusMove(RegistrationToken),
    Exit(RegistrationToken),
    /// The app to settle (settle.rs).
    Settle,
}

impl Driver {
    pub fn new(signal: LoopSignal, handle: LoopHandle<'static, Driver>, desktop: Desktop) -> Self {
        Self {
            signal,
            handle,
            desktop,
            launch: None,
            log: Vec::new(),
            launches: 0,
            queue: VecDeque::new(),
            waiting: None,
            settling: None,
            settled: None,
        }
    }

    /// Goes on with the request that waited for the app to settle.
    pub(crate) fn on_settled(&mut self, settled: Settlement) {
        self.settled = Some(settled);
        self.waiting = None;
        self.run_queue();
    }

    /// Queues a request that runs in order, if an app runs, and runs what can.
    fn enqueue(&mut self, request: Ordered) {
        if self.launch.is_none() {
            request.fail(ErrorCode::NotRunning, "no app runs");
            return;
        }
        self.queue.push_back(request);
        self.run_queue();
    }

    /// Runs the queued requests, until one waits.
    fn run_queue(&mut self) {
        while self.waiting.is_none() {
            let Some(request) = self.queue.pop_front() else {
                return;
            };
            // A request that looks at the app settles it first.
            if request.settles() && self.settled.is_none() {
                self.settled = self.start_settle(request.settle_timeout_ms());
                if self.settled.is_none() {
                    self.queue.push_front(request);
                    self.waiting = Some(Waiting::Settle);
                    return;
                }
            }
            let settled = self.settled.take();
            match request {
                Ordered::Act {
                    mut steps,
                    space,
                    window,
                    reply,
                } => match self.run_actions(&mut steps, space, window) {
                    Ok(true) => reply.ok(&Empty {}),
                    // It waits: it stays first.
                    Ok(false) => self.queue.push_front(Ordered::Act {
                        steps,
                        space,
                        window,
                        reply,
                    }),
                    Err((code, message)) => {
                        self.release_all();
                        reply.fail(code, message);
                    }
                },
                Ordered::Settle(_, reply) => {
                    reply.ok(&settled.expect("a settle request settles first"));
                }
                Ordered::Screenshot(params, reply) => self.screenshot_now(
                    &params,
                    settled.expect("a screenshot settles first"),
                    reply,
                ),
                Ordered::Window(params, reply) => self.window_now(&params, reply),
                Ordered::Windows(_, reply) => self.windows_now(reply),
                Ordered::Cursor(reply) => self.cursor_now(reply),
                Ordered::Close(params, reply) => self.close_now(&params, reply),
            }
        }
    }

    /// Does `steps`, in order, until one waits. Returns whether all are done.
    /// A gesture becomes its actions, each done once its time has come and
    /// stamped with that time, not the time it is done at.
    fn run_actions(
        &mut self,
        steps: &mut VecDeque<Step>,
        space: Space,
        window: Option<WindowId>,
    ) -> Result<bool, actions::ActionError> {
        while let Some(step) = steps.pop_front() {
            let Some(launch) = &mut self.launch else {
                return Err((ErrorCode::NotRunning, "the app has exited".to_owned()));
            };
            let now = launch.compositor.now();
            match step {
                Step::Action(Action::Wait { ms }) => {
                    let duration = Duration::from_millis(u64::from(ms));
                    self.wait_for(duration, Waiting::Time, Driver::run_queue)?;
                    return Ok(false);
                }
                Step::Action(Action::FocusMoved) => {
                    if take_focus_move(launch) {
                        continue;
                    }
                    self.wait_for(FOCUS_MOVE_TIMEOUT, Waiting::FocusMove, |driver| {
                        if let Some(Ordered::Act { reply, .. }) = driver.queue.pop_front() {
                            driver.release_all();
                            reply.fail(
                                ErrorCode::Timeout,
                                format!(
                                    "the keyboard's focus did not move in {} seconds",
                                    FOCUS_MOVE_TIMEOUT.as_secs()
                                ),
                            );
                        }
                        driver.run_queue();
                    })?;
                    return Ok(false);
                }
                Step::Action(action) => {
                    let finger = launch.compositor.free_finger();
                    match gestures::expand(&action, finger)
                        .map_err(|message| (ErrorCode::InvalidAction, message))?
                    {
                        Some(timed) => {
                            for Timed { at, action } in timed.into_iter().rev() {
                                steps.push_front(Step::At(now + at, action));
                            }
                        }
                        None => actions::perform(launch, &action, space, window, now)?,
                    }
                }
                Step::At(time, action) => {
                    match time.checked_sub(now).filter(|wait| !wait.is_zero()) {
                        Some(wait) => {
                            steps.push_front(Step::At(time, action));
                            self.wait_for(wait, Waiting::Time, Driver::run_queue)?;
                            return Ok(false);
                        }
                        None => actions::perform(launch, &action, space, window, time)?,
                    }
                }
            }
        }
        Ok(true)
    }

    /// Makes the first request wait `duration`, for what `waiting` says,
    /// then calls `then`.
    fn wait_for(
        &mut self,
        duration: Duration,
        waiting: fn(RegistrationToken) -> Waiting,
        then: fn(&mut Driver),
    ) -> Result<(), actions::ActionError> {
        let token = self
            .handle
            .insert_source(Timer::from_duration(duration), move |_, (), driver| {
                driver.waiting = None;
                then(driver);
                TimeoutAction::Drop
            })
            .map_err(|error| (ErrorCode::Internal, error.error.to_string()))?;
        self.waiting = Some(waiting(token));
        Ok(())
    }

    /// Releases what input left pressed.
    fn release_all(&mut self) {
        if let Some(launch) = &mut self.launch {
            launch.compositor.release_all();
        }
    }

    /// Acts on what the compositor's clients changed: answers `launch` once
    /// the app's window shows, goes on with an `act` that waited for the
    /// keyboard's focus to move, and schedules the output's refresh once one
    /// is due.
    pub(crate) fn after_compositor_change(&mut self) {
        let Some(launch) = &mut self.launch else {
            return;
        };
        // An app that says when it is ready, once it has drawn its first
        // views, as a development build does; any other, as its main window
        // shows with the focus.
        let ready = !launch.compositor.driven.is_bound() || launch.compositor.driven.ready;
        if launch.pending.is_some() && ready && launch.compositor.focused_main_window().is_some() {
            launch.focus_known = launch.compositor.keyboard_focus();
            let pid = launch.app.pid();
            if let Some(reply) = launch.pending.take() {
                reply.ok(&Launched { pid });
            }
        }
        if let Some(Waiting::FocusMove(token)) = self.waiting
            && take_focus_move(launch)
        {
            self.handle.remove(token);
            self.waiting = None;
            self.run_queue();
        }
        if let Some(Waiting::Settle) = self.waiting {
            self.recheck_settle();
        }
        self.schedule_refresh();
    }

    /// Fails the requests waiting in order, as the app has gone.
    pub(crate) fn cancel_queue(&mut self) {
        if let Some(Waiting::Time(token) | Waiting::FocusMove(token) | Waiting::Exit(token)) =
            self.waiting.take()
        {
            self.handle.remove(token);
        }
        self.cancel_settle();
        self.settled = None;
        for request in self.queue.drain(..) {
            request.fail(ErrorCode::NotRunning, "the app has exited");
        }
    }

    /// Asks the app's windows to close, and waits for it to exit, until the
    /// deadline, when it kills it.
    fn close_now(&mut self, params: &CloseParams, reply: Responder<Exited>) {
        let Some(launch) = &mut self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        launch.compositor.close_windows();
        launch.closing = Some(reply);
        let timeout = params
            .timeout_ms
            .map_or(CLOSE_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let timer = self
            .handle
            .insert_source(Timer::from_duration(timeout), |_, (), driver| {
                // It stays open, as an app whose dialog keeps its window open
                // does: it is killed, and `close` replies once it has gone.
                if let Some(launch) = &mut driver.launch {
                    launch.killed = true;
                    launch.app.kill();
                }
                TimeoutAction::Drop
            });
        match timer {
            Ok(token) => self.waiting = Some(Waiting::Exit(token)),
            Err(error) => {
                if let Some(reply) = self
                    .launch
                    .as_mut()
                    .and_then(|launch| launch.closing.take())
                {
                    reply.fail(ErrorCode::Internal, error.error.to_string());
                }
            }
        }
    }

    fn screenshot_now(
        &mut self,
        params: &ScreenshotParams,
        settle: Settlement,
        reply: Responder<Screenshot>,
    ) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let compositor = &launch.compositor;
        let area = match params.area {
            ScreenshotArea::Window => match compositor.window_or_main(params.window) {
                Ok(window) => Area::Window(window),
                Err(message) => return reply.fail(ErrorCode::NoWindow, message),
            },
            ScreenshotArea::Screen if params.window.is_some() => {
                return reply.fail(
                    ErrorCode::InvalidRequest,
                    "a screenshot of the screen shows every window: `window` is for `area: window`",
                );
            }
            ScreenshotArea::Screen => Area::Screen,
        };
        match compositor::capture(compositor, area) {
            Ok(image) => match crate::png::save(&image, Path::new(&params.file)) {
                Ok(()) => reply.ok(&Screenshot {
                    width: u32::try_from(image.width).unwrap_or(u32::MAX),
                    height: u32::try_from(image.height).unwrap_or(u32::MAX),
                    settle,
                }),
                Err(error) => reply.fail(ErrorCode::Io, format!("{}: {error}", params.file)),
            },
            Err(CaptureError::NoWindow) => reply.fail(ErrorCode::NoWindow, "the window has gone"),
            Err(CaptureError::Unsupported(why)) => reply.fail(ErrorCode::UnsupportedSurface, why),
        }
    }

    fn window_now(&self, params: &WindowParams, reply: Responder<WindowGeometry>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        match launch.compositor.window_or_main(params.window) {
            Ok(window) => reply.ok(&geometry(&launch.compositor, window)),
            Err(message) => reply.fail(ErrorCode::NoWindow, message),
        }
    }

    fn windows_now(&self, reply: Responder<Windows>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let compositor = &launch.compositor;
        let windows = compositor
            .windows()
            .into_iter()
            .filter_map(|window| {
                let (title, app_id) = compositor::title_and_app_id(window);
                Some(WindowInfo {
                    id: compositor::window_id(window)?,
                    title,
                    app_id,
                    parent: compositor.parent_id(window),
                    active: compositor::is_active(window),
                    geometry: geometry(compositor, window),
                })
            })
            .collect();
        reply.ok(&Windows { windows });
    }

    fn cursor_now(&self, reply: Responder<Cursor>) {
        reply.ok(&Cursor {
            name: self
                .launch
                .as_ref()
                .and_then(|launch| launch.compositor.cursor_name()),
        });
    }
}

/// Where a window that shows is on the screen.
fn geometry(compositor: &Compositor, window: &Window) -> WindowGeometry {
    let geometry = compositor
        .space
        .element_geometry(window)
        .unwrap_or_default();
    WindowGeometry {
        x: geometry.loc.x,
        y: geometry.loc.y,
        width: geometry.size.w,
        height: geometry.size.h,
    }
}

/// Whether the keyboard's focus has moved to another surface than it was on
/// when last known, and if so, knows it there.
fn take_focus_move(launch: &mut Launch) -> bool {
    let focus = launch.compositor.keyboard_focus();
    if focus.is_none() || focus == launch.focus_known {
        return false;
    }
    launch.focus_known = focus;
    true
}

impl Ordered {
    /// Whether the request settles the app before it runs, as it looks at
    /// it.
    fn settles(&self) -> bool {
        !matches!(
            self,
            Ordered::Act { .. } | Ordered::Cursor(_) | Ordered::Close(..)
        )
    }

    /// How long the request may wait for the app to settle, if it says.
    fn settle_timeout_ms(&self) -> Option<u32> {
        match self {
            Ordered::Settle(params, _) | Ordered::Windows(params, _) => params.timeout_ms,
            Ordered::Screenshot(params, _) => params.timeout_ms,
            Ordered::Window(params, _) => params.timeout_ms,
            Ordered::Act { .. } | Ordered::Cursor(_) | Ordered::Close(..) => None,
        }
    }

    fn fail(self, code: ErrorCode, message: &str) {
        match self {
            Ordered::Act { reply, .. } => reply.fail(code, message),
            Ordered::Settle(_, reply) => reply.fail(code, message),
            Ordered::Screenshot(_, reply) => reply.fail(code, message),
            Ordered::Window(_, reply) => reply.fail(code, message),
            Ordered::Windows(_, reply) => reply.fail(code, message),
            Ordered::Cursor(reply) => reply.fail(code, message),
            Ordered::Close(_, reply) => reply.fail(code, message),
        }
    }
}

impl Handler for Driver {
    fn launch(&mut self, params: LaunchParams, reply: Responder<Launched>) {
        if self.launch.is_some() {
            reply.fail(ErrorCode::Busy, "an app runs already");
            return;
        }
        self.start_launch(&params, reply);
    }

    fn act(&mut self, params: ActParams, reply: Responder<Empty>) {
        self.enqueue(Ordered::Act {
            steps: params.actions.into_iter().map(Step::Action).collect(),
            space: params.space,
            window: params.window,
            reply,
        });
    }

    fn settle(&mut self, params: SettleParams, reply: Responder<Settlement>) {
        self.enqueue(Ordered::Settle(params, reply));
    }

    fn screenshot(&mut self, params: ScreenshotParams, reply: Responder<Screenshot>) {
        self.enqueue(Ordered::Screenshot(params, reply));
    }

    fn window(&mut self, params: WindowParams, reply: Responder<WindowGeometry>) {
        self.enqueue(Ordered::Window(params, reply));
    }

    fn windows(&mut self, params: SettleParams, reply: Responder<Windows>) {
        self.enqueue(Ordered::Windows(params, reply));
    }

    fn cursor(&mut self, _params: Empty, reply: Responder<Cursor>) {
        self.enqueue(Ordered::Cursor(reply));
    }

    fn close(&mut self, params: CloseParams, reply: Responder<Exited>) {
        self.enqueue(Ordered::Close(params, reply));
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
