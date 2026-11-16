//! The driver: what answers the protocol's requests (protocol.rs), on the
//! event loop, with the launch, if any (launch.rs).
//!
//! The requests about what the app shows and what is done to it (`act`,
//! `settle`, `screenshot`, `tree`, `windows`, `notifications`, `cursor`,
//! `close`)
//! run one after the other, in the order they came, as a person acts and
//! then looks: an `act` that waits, for time, for a gesture's next point or
//! for the keyboard's focus to move, holds back those after it. `hello`,
//! `logs` and `shutdown` answer at once, and `waitLog` once the app logs
//! what it waits for, while the others go on.

use std::collections::VecDeque;
use std::fmt::Write as _;
use std::path::Path;
use std::time::Duration;

use calloop::timer::{TimeoutAction, Timer};
use calloop::{LoopHandle, LoopSignal, RegistrationToken};

use smithay::desktop::Window;

use crate::accessibility::text;
use crate::accessibility::tree::{AccessibilityTree, Node};
use crate::actions;
use crate::compositor::{self, Area, CaptureError, Compositor};
use crate::desktop::Desktop;
use crate::gestures::{self, Timed};
use crate::launch::Launch;
use crate::log::Log;
use crate::protocol::{
    self, ActParams, Action, Call, CloseParams, Cursor, Empty, ErrorCode, Exited, FileChooserInfo,
    FileChooserState, Hello, LaunchParams, Launched, LogFound, LogText, LogsParams,
    NotificationInfo, Notifications, ReplySink, Request, Responder, Screenshot, ScreenshotArea,
    ScreenshotParams, SettleParams, Settlement, Tree, TreeFormat, TreeParams, WaitLogParams,
    WindowGeometry, WindowId, WindowInfo, Windows,
};
use crate::settle::Settling;

/// How long `focusMoved` waits for the keyboard's focus to move.
const FOCUS_MOVE_TIMEOUT: Duration = Duration::from_secs(20);
/// How long `close` waits for the app to exit, unless it says.
const CLOSE_TIMEOUT: Duration = Duration::from_secs(10);
/// How long `waitLog` waits, unless it says.
const WAIT_LOG_TIMEOUT: Duration = Duration::from_secs(30);

/// The driver, which answers the requests.
pub struct Driver {
    pub(crate) signal: LoopSignal,
    pub(crate) handle: LoopHandle<'static, Driver>,
    pub(crate) desktop: Desktop,
    pub(crate) launch: Option<Launch>,
    /// The last launch's app's log, which outlives its launch.
    pub(crate) log: Log,
    /// The `waitLog`s waiting, each with the timer that ends it, by id.
    log_waits: Vec<LogWait>,
    next_log_wait: u64,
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

/// A `waitLog` waiting for its text.
struct LogWait {
    id: u64,
    text: String,
    from: u64,
    reply: Responder<LogFound>,
    timer: RegistrationToken,
}

/// A request that runs in order.
enum Ordered {
    Act {
        steps: VecDeque<Step>,
        window: Option<WindowId>,
        reply: Responder<Empty>,
    },
    Settle(SettleParams, Responder<Settlement>),
    Screenshot(ScreenshotParams, Responder<Screenshot>),
    Tree(TreeParams, Responder<Tree>),
    Windows(SettleParams, Responder<Windows>),
    Notifications(SettleParams, Responder<Notifications>),
    FileChooser(SettleParams, Responder<FileChooserState>),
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
    /// The accessibility thread to read the tree, for `tree`, which the app
    /// had settled for.
    Tree {
        params: TreeParams,
        settle: Settlement,
        reply: Responder<Tree>,
    },
    /// The portal to read the notifications, for `notifications`, which the
    /// app had settled for.
    Notifications(Settlement, Responder<Notifications>),
    /// The portal to read the file dialog, for `fileChooser`, which the app
    /// had settled for.
    FileChooser(Settlement, Responder<FileChooserState>),
    /// The portal to press a notification or answer a file dialog, for the
    /// `act` first, once the app has the answer.
    Portal,
}

/// What the portal answered with.
pub enum PortalAnswer {
    Notifications(Vec<NotificationInfo>),
    FileChooser(Option<FileChooserInfo>),
    /// It did what an action asked.
    Done,
}

impl Driver {
    pub fn new(signal: LoopSignal, handle: LoopHandle<'static, Driver>, desktop: Desktop) -> Self {
        Self {
            signal,
            handle,
            desktop,
            launch: None,
            log: Log::default(),
            log_waits: Vec::new(),
            next_log_wait: 0,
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
            // With what the app logged as errors until now.
            let settled = self.settled.take().map(|mut settled| {
                settled.errors = self.log.take_errors(false);
                settled
            });
            match request {
                Ordered::Act {
                    mut steps,
                    window,
                    reply,
                } => match self.run_actions(&mut steps, window) {
                    Ok(true) => reply.ok(&Empty {}),
                    // It waits: it stays first.
                    Ok(false) => self.queue.push_front(Ordered::Act {
                        steps,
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
                Ordered::Tree(params, reply) => {
                    self.tree_now(params, settled.expect("a tree settles first"), reply);
                }
                Ordered::Windows(_, reply) => self.windows_now(reply),
                Ordered::Notifications(_, reply) => {
                    self.notifications_now(settled.expect("a read settles first"), reply);
                }
                Ordered::FileChooser(_, reply) => {
                    self.file_chooser_now(settled.expect("a read settles first"), reply);
                }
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
                Step::Action(Action::Notification { id, button }) => {
                    let Some(portal) = &launch.portal else {
                        return Err((
                            ErrorCode::Portal,
                            "the app was launched without `portal`".to_owned(),
                        ));
                    };
                    if !portal.press(id, button) {
                        return Err((ErrorCode::Portal, portal_gone(launch)));
                    }
                    self.waiting = Some(Waiting::Portal);
                    return Ok(false);
                }
                Step::Action(action @ (Action::ChooseFiles { .. } | Action::CancelFileChooser)) => {
                    let Some(portal) = &launch.portal else {
                        return Err((
                            ErrorCode::Portal,
                            "the app was launched without `portal`".to_owned(),
                        ));
                    };
                    let uris = match action {
                        Action::ChooseFiles { paths } => Some(
                            paths
                                .iter()
                                .map(|path| file_uri(&launch.home(), path))
                                .collect::<Result<Vec<_>, _>>()
                                .map_err(|why| (ErrorCode::InvalidAction, why))?,
                        ),
                        _ => None,
                    };
                    if !portal.answer_file_chooser(launch.app.pid(), uris) {
                        return Err((ErrorCode::Portal, portal_gone(launch)));
                    }
                    self.waiting = Some(Waiting::Portal);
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
                        None => actions::perform(launch, &action, window, now)?,
                    }
                }
                Step::At(time, action) => {
                    match time.checked_sub(now).filter(|wait| !wait.is_zero()) {
                        Some(wait) => {
                            steps.push_front(Step::At(time, action));
                            self.wait_for(wait, Waiting::Time, Driver::run_queue)?;
                            return Ok(false);
                        }
                        None => actions::perform(launch, &action, window, time)?,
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
        match self.waiting.take() {
            Some(Waiting::Time(token) | Waiting::FocusMove(token) | Waiting::Exit(token)) => {
                self.handle.remove(token);
            }
            Some(Waiting::Tree { reply, .. }) => {
                reply.fail(ErrorCode::NotRunning, "the app has exited");
            }
            Some(Waiting::Notifications(_, reply)) => {
                reply.fail(ErrorCode::NotRunning, "the app has exited");
            }
            Some(Waiting::FileChooser(_, reply)) => {
                reply.fail(ErrorCode::NotRunning, "the app has exited");
            }
            Some(Waiting::Settle | Waiting::Portal) | None => {}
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

    /// Asks the accessibility thread for the app's tree, which `on_tree`
    /// answers with.
    fn tree_now(&mut self, params: TreeParams, settle: Settlement, reply: Responder<Tree>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let Some(accessibility) = &launch.accessibility else {
            reply.fail(
                ErrorCode::Accessibility,
                "the app was launched without `accessibility`",
            );
            return;
        };
        if let Some(why) = &launch.accessibility_failed {
            reply.fail(ErrorCode::Accessibility, why.clone());
            return;
        }
        if !accessibility.read_tree(launch.app.pid()) {
            reply.fail(ErrorCode::Accessibility, "the accessibility bus has gone");
            return;
        }
        self.waiting = Some(Waiting::Tree {
            params,
            settle,
            reply,
        });
    }

    /// Answers the `tree` that waited for the accessibility thread, with
    /// what it read, and goes on with the requests after it.
    pub(crate) fn on_tree(&mut self, tree: Result<Box<Node>, String>) {
        if !matches!(self.waiting, Some(Waiting::Tree { .. })) {
            return;
        }
        let Some(Waiting::Tree {
            params,
            settle,
            reply,
        }) = self.waiting.take()
        else {
            return;
        };
        match tree {
            Err(why) => reply.fail(ErrorCode::Accessibility, why),
            Ok(application) => {
                let launch = self.launch.as_ref();
                let tree = AccessibilityTree {
                    application: *application,
                    announcements: launch
                        .map(|launch| launch.announcements.clone())
                        .unwrap_or_default(),
                };
                answer_tree(&params, tree, settle, reply);
            }
        }
        self.run_queue();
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
            .filter_map(|window| window_info(compositor, window))
            .collect();
        reply.ok(&Windows { windows });
    }

    /// Asks the portal for the notifications, which `on_portal_answer`
    /// answers with.
    fn notifications_now(&mut self, settle: Settlement, reply: Responder<Notifications>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let Some(portal) = &launch.portal else {
            reply.fail(ErrorCode::Portal, "the app was launched without `portal`");
            return;
        };
        if !portal.read_notifications(launch.app.pid()) {
            reply.fail(ErrorCode::Portal, portal_gone(launch));
            return;
        }
        self.waiting = Some(Waiting::Notifications(settle, reply));
    }

    /// Asks the portal for the file dialog, which `on_portal_answer`
    /// answers with.
    fn file_chooser_now(&mut self, settle: Settlement, reply: Responder<FileChooserState>) {
        let Some(launch) = &self.launch else {
            reply.fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        let Some(portal) = &launch.portal else {
            reply.fail(ErrorCode::Portal, "the app was launched without `portal`");
            return;
        };
        if !portal.read_file_chooser(launch.app.pid()) {
            reply.fail(ErrorCode::Portal, portal_gone(launch));
            return;
        }
        self.waiting = Some(Waiting::FileChooser(settle, reply));
    }

    /// Answers the request that waited for the portal, with what it read,
    /// or goes on with the `act` that pressed a notification or answered a
    /// file dialog, and with the requests after it.
    pub(crate) fn on_portal_answer(&mut self, answer: Result<PortalAnswer, String>) {
        match self.waiting.take() {
            Some(Waiting::Notifications(settle, reply)) => match answer {
                Ok(PortalAnswer::Notifications(notifications)) => {
                    reply.ok(&Notifications {
                        notifications,
                        settle,
                    });
                }
                Ok(_) => reply.fail(ErrorCode::Portal, "the portal answered something else"),
                Err(why) => reply.fail(ErrorCode::Portal, why),
            },
            Some(Waiting::FileChooser(settle, reply)) => match answer {
                Ok(PortalAnswer::FileChooser(mut dialog)) => {
                    // The directory it starts in, in the app's home as
                    // `chooseFiles` takes it, as the home is the launch's.
                    if let (Some(dialog), Some(launch)) = (&mut dialog, &self.launch) {
                        let home = launch.home();
                        let in_home = dialog.current_folder.as_deref().and_then(|folder| {
                            std::path::Path::new(folder).strip_prefix(&home).ok()
                        });
                        if let Some(relative) = in_home {
                            dialog.current_folder = Some(format!("~/{}", relative.display()));
                        }
                    }
                    reply.ok(&FileChooserState { dialog, settle });
                }
                Ok(_) => reply.fail(ErrorCode::Portal, "the portal answered something else"),
                Err(why) => reply.fail(ErrorCode::Portal, why),
            },
            Some(Waiting::Portal) => {
                if let Err(why) = answer
                    && let Some(Ordered::Act { reply, .. }) = self.queue.pop_front()
                {
                    self.release_all();
                    reply.fail(ErrorCode::InvalidAction, why);
                }
            }
            waiting => {
                self.waiting = waiting;
                return;
            }
        }
        self.run_queue();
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

impl Driver {
    /// Answers the `waitLog`s whose text the app has logged.
    pub(crate) fn check_log_waits(&mut self) {
        let mut index = 0;
        while index < self.log_waits.len() {
            let wait = &self.log_waits[index];
            if let Some(end) = self.log.find(&wait.text, wait.from) {
                let wait = self.log_waits.remove(index);
                self.handle.remove(wait.timer);
                wait.reply.ok(&LogFound { end });
            } else {
                index += 1;
            }
        }
    }

    /// Fails the `waitLog`s waiting, as the app has gone without logging
    /// their text.
    pub(crate) fn fail_log_waits(&mut self) {
        for wait in self.log_waits.drain(..) {
            self.handle.remove(wait.timer);
            wait.reply.fail(
                ErrorCode::AppExited,
                format!("the app exited without logging \"{}\"", wait.text),
            );
        }
    }
}

/// Replies to `tree` with the tree in the format asked for, or saves it to
/// the file asked for.
fn answer_tree(
    params: &TreeParams,
    tree: AccessibilityTree,
    settle: Settlement,
    reply: Responder<Tree>,
) {
    let written = match params.format {
        TreeFormat::Text => text::render(&tree),
        TreeFormat::Json if params.file.is_some() => match serde_json::to_string_pretty(&tree) {
            Ok(json) => json + "\n",
            Err(error) => return reply.fail(ErrorCode::Internal, error.to_string()),
        },
        TreeFormat::Json => {
            return reply.ok(&Tree {
                json: Some(tree),
                text: None,
                settle,
            });
        }
    };
    match &params.file {
        Some(file) => match std::fs::write(file, written) {
            Ok(()) => reply.ok(&Tree {
                json: None,
                text: None,
                settle,
            }),
            Err(error) => reply.fail(ErrorCode::Io, format!("{file}: {error}")),
        },
        None => reply.ok(&Tree {
            json: None,
            text: Some(written),
            settle,
        }),
    }
}

/// A window of the app, as `windows` says it.
fn window_info(compositor: &Compositor, window: &Window) -> Option<WindowInfo> {
    let (title, app_id) = compositor::title_and_app_id(window);
    Some(WindowInfo {
        id: compositor::window_id(window)?,
        title,
        app_id,
        parent: compositor.parent_id(window),
        active: compositor::is_active(window),
        geometry: geometry(compositor, window),
    })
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

/// The `file://` URI of a path a person chooses: an absolute one, or one in
/// the app's `home`, `~/notes.txt`.
fn file_uri(home: &std::path::Path, path: &str) -> Result<String, String> {
    let path = match path.strip_prefix("~/") {
        Some(relative) => home.join(relative),
        None if path.starts_with('/') => std::path::PathBuf::from(path),
        None => {
            return Err(format!(
                "\"{path}\" is neither absolute nor in the app's home, as ~/{path}"
            ));
        }
    };
    let mut uri = "file://".to_owned();
    for byte in path.as_os_str().as_encoded_bytes() {
        if byte.is_ascii_alphanumeric() || b"/-._~".contains(byte) {
            uri.push(char::from(*byte));
        } else {
            let _ = write!(uri, "%{byte:02X}");
        }
    }
    Ok(uri)
}

/// Why the portal can't answer, as it has gone.
fn portal_gone(launch: &Launch) -> String {
    launch
        .portal_failed
        .clone()
        .unwrap_or_else(|| "the desktop's portal has gone".to_owned())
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
            Ordered::Settle(params, _)
            | Ordered::Windows(params, _)
            | Ordered::Notifications(params, _)
            | Ordered::FileChooser(params, _) => params.timeout_ms,
            Ordered::Screenshot(params, _) => params.timeout_ms,
            Ordered::Tree(params, _) => params.timeout_ms,
            Ordered::Act { .. } | Ordered::Cursor(_) | Ordered::Close(..) => None,
        }
    }

    fn fail(self, code: ErrorCode, message: &str) {
        match self {
            Ordered::Act { reply, .. } => reply.fail(code, message),
            Ordered::Settle(_, reply) => reply.fail(code, message),
            Ordered::Screenshot(_, reply) => reply.fail(code, message),
            Ordered::Tree(_, reply) => reply.fail(code, message),
            Ordered::Windows(_, reply) => reply.fail(code, message),
            Ordered::Notifications(_, reply) => reply.fail(code, message),
            Ordered::FileChooser(_, reply) => reply.fail(code, message),
            Ordered::Cursor(reply) => reply.fail(code, message),
            Ordered::Close(_, reply) => reply.fail(code, message),
        }
    }
}

impl Driver {
    /// Answers a request, now or later, with replies to `sink`.
    pub fn answer(&mut self, request: Request, sink: &ReplySink) {
        let id = request.id;
        let sink = sink.clone();
        match request.call {
            Call::Hello(_) => hello(Responder::new(id, sink)),
            Call::Launch(params) => self.launch(&params, Responder::new(id, sink)),
            Call::Act(params) => self.act(params, Responder::new(id, sink)),
            Call::Settle(params) => self.enqueue(Ordered::Settle(params, Responder::new(id, sink))),
            Call::Screenshot(params) => {
                self.enqueue(Ordered::Screenshot(params, Responder::new(id, sink)));
            }
            Call::Tree(params) => self.enqueue(Ordered::Tree(params, Responder::new(id, sink))),
            Call::Windows(params) => {
                self.enqueue(Ordered::Windows(params, Responder::new(id, sink)));
            }
            Call::Notifications(params) => {
                self.enqueue(Ordered::Notifications(params, Responder::new(id, sink)));
            }
            Call::FileChooser(params) => {
                self.enqueue(Ordered::FileChooser(params, Responder::new(id, sink)));
            }
            Call::Cursor(_) => self.enqueue(Ordered::Cursor(Responder::new(id, sink))),
            Call::Close(params) => self.enqueue(Ordered::Close(params, Responder::new(id, sink))),
            Call::Logs(params) => self.logs(&params, Responder::new(id, sink)),
            Call::WaitLog(params) => self.wait_log(params, Responder::new(id, sink)),
            Call::Shutdown(_) => self.shutdown(Responder::new(id, sink)),
        }
    }

    fn launch(&mut self, params: &LaunchParams, reply: Responder<Launched>) {
        if self.launch.is_some() {
            reply.fail(ErrorCode::Busy, "an app runs already");
            return;
        }
        self.start_launch(params, reply);
    }

    fn act(&mut self, params: ActParams, reply: Responder<Empty>) {
        self.enqueue(Ordered::Act {
            steps: params.actions.into_iter().map(Step::Action).collect(),
            window: params.window,
            reply,
        });
    }

    fn logs(&self, params: &LogsParams, reply: Responder<LogText>) {
        let (text, start) = self.log.text_from(params.from);
        reply.ok(&LogText {
            text,
            start,
            end: self.log.end(),
        });
    }

    fn wait_log(&mut self, params: WaitLogParams, reply: Responder<LogFound>) {
        let from = params.from;
        if let Some(end) = self.log.find(&params.text, from) {
            reply.ok(&LogFound { end });
            return;
        }
        if self.launch.is_none() {
            reply.fail(
                ErrorCode::NotRunning,
                format!("no app runs, and its log has no \"{}\"", params.text),
            );
            return;
        }
        let timeout = params
            .timeout_ms
            .map_or(WAIT_LOG_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let id = self.next_log_wait;
        self.next_log_wait += 1;
        let timer =
            self.handle
                .insert_source(Timer::from_duration(timeout), move |_, (), driver| {
                    if let Some(index) = driver.log_waits.iter().position(|wait| wait.id == id) {
                        let wait = driver.log_waits.remove(index);
                        wait.reply.fail(
                            ErrorCode::Timeout,
                            format!(
                                "the app did not log \"{}\" in {} seconds",
                                wait.text,
                                timeout.as_secs_f32()
                            ),
                        );
                    }
                    TimeoutAction::Drop
                });
        match timer {
            Ok(timer) => self.log_waits.push(LogWait {
                id,
                text: params.text,
                from,
                reply,
                timer,
            }),
            Err(error) => reply.fail(ErrorCode::Internal, error.error.to_string()),
        }
    }

    fn shutdown(&mut self, reply: Responder<Empty>) {
        self.end_launch();
        reply.ok(&Empty {});
        self.signal.stop();
    }
}

/// Says the protocol's version, and the driver's.
fn hello(reply: Responder<Hello>) {
    reply.ok(&Hello {
        protocol: protocol::PROTOCOL_VERSION,
        driver: env!("CARGO_PKG_VERSION").to_owned(),
    });
}
