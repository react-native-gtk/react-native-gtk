//! The automation tool: what answers the protocol's requests (protocol.rs), each as a
//! task on the event loop's executor, with the launch, if any (launch.rs).
//!
//! The requests about what the app shows and what is done to it (`act`,
//! `settle`, `screenshot`, `record`, `tree`, `windows`, `desktop`,
//! `clipboard`, `cursor`, `close`) run one after the other, in the order
//! they came, as a person acts and then looks, on the launch that ran when
//! they came, and fail once it has ended; `stopRecording` runs in their
//! order too, and ends a recording whether or not its launch has. `hello`,
//! `logs` and `shutdown` answer at once, and `launch`, `waitLog` and
//! `waitExit` once what they wait for comes, while the others go on.
//!
//! The tasks share the automation tool's state with the event loop's sources, and
//! borrow what they need between waits, never across one: a launch only
//! through `with_launch`, whose borrow ends with its closure.

use std::cell::{Cell, RefCell};
use std::fmt::Write as _;
use std::future::Future;
use std::io;
use std::ops::Deref;
use std::pin::pin;
use std::rc::Rc;
use std::time::{Duration, Instant};

use base64::prelude::{BASE64_STANDARD, Engine as _};
use calloop::futures::Scheduler;
use calloop::{EventLoop, LoopHandle, LoopSignal};
use futures_channel::mpsc::{UnboundedSender, unbounded};
use futures_channel::oneshot::Canceled;
use futures_util::StreamExt;
use futures_util::future::{Either, LocalBoxFuture, select};
use serde::Serialize;
use smithay::desktop::Window;

use crate::accessibility::tree::AccessibilityTree;
use crate::accessibility::{Accessibility, text};
use crate::actions::{self, DesktopAction, Step, Timed};
use crate::compositor::{self, Area, CaptureError, Compositor};
use crate::desktop::Desktop;
use crate::launch::{AppExit, Headless, Launch, Server};
use crate::log::Log;
use crate::portal;
use crate::profiler::Profiler;
use crate::protocol::{
    self, ActParams, Call, CaptureArea, Clipboard, ClipboardOwner, CloseParams, Cursor, Empty,
    ErrorCode, Exited, Failure, Hello, LaunchParams, Launched, LogFound, LogText, LogsParams, Mark,
    MarkList, MarksParams, RecordParams, Recorded, ReplySink, Request, Responder, Screenshot,
    ScreenshotParams, SettleParams, Settlement, Tree, TreeFormat, TreeParams, WaitLogParams,
    WindowGeometry, WindowInfo, Windows,
};
use crate::recording::Recording;
use crate::settle::{Check, Settling};
use crate::wait::{Changes, Sleep};

/// How long the app's window may take to show, unless `launch` says.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(20);
/// How long `focusMoved` waits for the keyboard's focus to move.
const FOCUS_MOVE_TIMEOUT: Duration = Duration::from_secs(20);
/// How long `close` waits for the app to exit, unless it says.
const CLOSE_TIMEOUT: Duration = Duration::from_secs(10);
/// How long `waitLog` waits, unless it says.
const WAIT_LOG_TIMEOUT: Duration = Duration::from_secs(30);

/// The automation tool, which answers the requests: its state, shared.
#[derive(Clone)]
pub struct Automation(Rc<State>);

pub struct State {
    pub signal: LoopSignal,
    pub handle: LoopHandle<'static, Automation>,
    scheduler: Scheduler<()>,
    /// The requests that run in order, to the task that runs them.
    ordered: UnboundedSender<LocalBoxFuture<'static, ()>>,
    pub desktop: Desktop,
    pub launch: RefCell<Option<Launch>>,
    /// Whether a launch is starting, while it waits for Mutter.
    starting: Cell<bool>,
    /// The last launch's app's log, which outlives its launch.
    pub log: RefCell<Log>,
    /// How many launches there were: the last one's number.
    pub launches: Cell<u32>,
    /// How the last launch's app exited, once it has.
    pub exit: RefCell<Option<AppExit>>,
    /// The last launch's profiler, for a launch with `profile`, whose marks
    /// outlive its launch.
    pub profiler: RefCell<Option<Profiler>>,
    /// The recording, from `record` until `stopRecording`, which outlives
    /// its launch.
    pub recording: RefCell<Option<Recording>>,
    /// What wakes the requests that wait.
    pub changes: Changes,
}

impl Deref for Automation {
    type Target = State;

    fn deref(&self) -> &State {
        &self.0
    }
}

impl Automation {
    /// The automation tool on `event_loop`, with its executor, which runs the
    /// requests, on it.
    ///
    /// # Errors
    ///
    /// If the executor can't be made.
    pub fn new(event_loop: &EventLoop<'static, Automation>, desktop: Desktop) -> io::Result<Self> {
        let (executor, scheduler) = calloop::futures::executor().map_err(io::Error::other)?;
        event_loop
            .handle()
            .insert_source(executor, |(), (), _| {})
            .map_err(|error| io::Error::other(error.error))?;
        let (ordered, mut requests) = unbounded::<LocalBoxFuture<'static, ()>>();
        scheduler
            .schedule(async move {
                while let Some(request) = requests.next().await {
                    request.await;
                }
            })
            .map_err(io::Error::other)?;
        Ok(Self(Rc::new(State {
            signal: event_loop.get_signal(),
            handle: event_loop.handle(),
            scheduler,
            ordered,
            desktop,
            launch: RefCell::new(None),
            starting: Cell::new(false),
            log: RefCell::new(Log::default()),
            launches: Cell::new(0),
            exit: RefCell::new(None),
            profiler: RefCell::new(None),
            recording: RefCell::new(None),
            changes: Changes::default(),
        })))
    }

    /// Answers a request, now or later, with replies to `sink`.
    pub fn answer(&self, request: Request, sink: &ReplySink) {
        let id = request.id;
        match request.call {
            Call::Hello(_) => Responder::new(id, sink.clone()).ok(&hello()),
            Call::Launch(params) => {
                self.spawn(id, sink, |automation| async move {
                    automation.launch(params).await
                });
            }
            Call::Act(params) => self.order(id, sink, |automation, launch| async move {
                automation.act(launch, params).await
            }),
            Call::Settle(params) => self.order(id, sink, |automation, launch| async move {
                automation.settle(launch, params.timeout_ms).await
            }),
            Call::Screenshot(params) => self.order(id, sink, |automation, launch| async move {
                automation.screenshot(launch, params).await
            }),
            Call::Record(params) => self.order(id, sink, |automation, launch| async move {
                automation.record(launch, params).await
            }),
            Call::StopRecording(_) => self.queue(id, sink, |automation| async move {
                automation.stop_recording().await
            }),
            Call::Tree(params) => self.order(id, sink, |automation, launch| async move {
                automation.tree(launch, params).await
            }),
            Call::Windows(params) => self.order(id, sink, |automation, launch| async move {
                automation.windows(launch, params).await
            }),
            Call::Desktop(params) => self.order(id, sink, |automation, launch| async move {
                automation.desktop(launch, params).await
            }),
            Call::Clipboard(params) => self.order(id, sink, |automation, launch| async move {
                automation.clipboard(launch, params).await
            }),
            Call::Cursor(params) => self.order(id, sink, |automation, launch| async move {
                automation.cursor(launch, params).await
            }),
            Call::Close(params) => self.order(id, sink, |automation, launch| async move {
                automation.close(launch, params).await
            }),
            Call::WaitExit(_) => {
                self.spawn(id, sink, |automation| async move {
                    automation.wait_exit().await
                });
            }
            Call::Marks(params) => Responder::new(id, sink.clone()).reply(self.marks(&params)),
            Call::Logs(params) => Responder::new(id, sink.clone()).ok(&self.logs(&params)),
            Call::WaitLog(params) => {
                self.spawn(id, sink, |automation| async move {
                    automation.wait_log(params).await
                });
            }
            Call::Shutdown(_) => {
                self.end_launch();
                Responder::new(id, sink.clone()).ok(&Empty {});
                self.signal.stop();
            }
        }
    }

    /// Runs a request that waits, while the others go on, and replies with
    /// what it comes to.
    fn spawn<T, F>(
        &self,
        id: protocol::RequestId,
        sink: &ReplySink,
        run: impl FnOnce(Automation) -> F,
    ) where
        T: Serialize + 'static,
        F: Future<Output = Result<T, Failure>> + 'static,
    {
        let reply = Responder::new(id, sink.clone());
        let run = run(self.clone());
        // If the executor has gone, the request goes with it, and its
        // responder says so.
        let _ = self
            .scheduler
            .schedule(async move { reply.reply(run.await) });
    }

    /// Runs a request on the launch that runs, once those that came before
    /// it are done, and replies with what it comes to.
    fn order<T, F>(
        &self,
        id: protocol::RequestId,
        sink: &ReplySink,
        run: impl FnOnce(Automation, u32) -> F,
    ) where
        T: Serialize + 'static,
        F: Future<Output = Result<T, Failure>> + 'static,
    {
        let Some(launch) = self.running() else {
            Responder::<T>::new(id, sink.clone()).fail(ErrorCode::NotRunning, "no app runs");
            return;
        };
        self.queue(id, sink, |automation| run(automation, launch));
    }

    /// Runs a request once those that came before it are done, and replies
    /// with what it comes to.
    fn queue<T, F>(
        &self,
        id: protocol::RequestId,
        sink: &ReplySink,
        run: impl FnOnce(Automation) -> F,
    ) where
        T: Serialize + 'static,
        F: Future<Output = Result<T, Failure>> + 'static,
    {
        let reply = Responder::new(id, sink.clone());
        let run = run(self.clone());
        // The task that runs them lasts as long as the automation tool; if it has
        // gone, the request goes with it, and its responder says so.
        let _ = self
            .ordered
            .unbounded_send(Box::pin(async move { reply.reply(run.await) }));
    }

    /// The number of the launch that runs, if any.
    fn running(&self) -> Option<u32> {
        self.launch.borrow().as_ref().map(|launch| launch.number)
    }

    /// What `use_launch` makes of the launch `number`, while it runs. The
    /// borrow ends with `use_launch`.
    fn with_launch<R>(
        &self,
        number: u32,
        use_launch: impl FnOnce(&mut Launch) -> R,
    ) -> Result<R, Failure> {
        match self.launch.borrow_mut().as_mut() {
            Some(launch) if launch.number == number => Ok(use_launch(launch)),
            _ => Err((ErrorCode::NotRunning, "the app has exited".to_owned())),
        }
    }

    /// What `use_headless` makes of the automation tool's compositor, while
    /// the launch `number` runs on it. The borrow ends with `use_headless`.
    fn with_headless<R>(
        &self,
        number: u32,
        use_headless: impl FnOnce(&mut Headless) -> R,
    ) -> Result<R, Failure> {
        self.with_launch(number, |launch| launch.headless().map(use_headless))?
    }

    /// Why a thread of the launch `number` didn't answer: it has ended, or
    /// `why` says.
    fn unanswered(&self, number: u32, why: impl FnOnce(&Launch) -> Failure) -> Failure {
        self.with_launch(number, |launch| why(launch))
            .unwrap_or_else(|ended| ended)
    }

    /// Waits until `check` has an answer, or fails, checking it now and at
    /// each change, for `timeout` at most, `Duration::MAX` for ever: `None`
    /// if its time is up first.
    async fn wait_for<R>(
        &self,
        timeout: Duration,
        mut check: impl FnMut() -> Result<Option<R>, Failure>,
    ) -> Result<Option<R>, Failure> {
        let end = Instant::now().checked_add(timeout);
        loop {
            if let Some(answer) = check()? {
                return Ok(Some(answer));
            }
            let left = end.map_or(Duration::MAX, |end| {
                end.saturating_duration_since(Instant::now())
            });
            if left.is_zero() {
                return Ok(None);
            }
            select(self.changes.next(), Sleep::new(&self.handle, left)).await;
        }
    }

    /// Waits `duration`, while the launch `number` runs.
    async fn sleep(&self, number: u32, duration: Duration) -> Result<(), Failure> {
        self.wait_for(duration, || self.with_launch(number, |_| None::<()>))
            .await
            .map(drop)
    }
}

impl Automation {
    /// Starts the app, and answers once its window shows and has the
    /// keyboard's focus, and, for an app that says so, as a development
    /// build of a React Native GTK app does, once it has drawn its first
    /// views; on Mutter, once Mutter has shown its first frame.
    async fn launch(&self, params: LaunchParams) -> Result<Launched, Failure> {
        if self.running().is_some() || self.starting.get() {
            return Err((ErrorCode::Busy, "an app runs already".to_owned()));
        }
        let timeout = params
            .timeout_ms
            .map_or(LAUNCH_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let started = Instant::now();
        if params.open.is_some() && params.dbus_activate.is_none() {
            return Err((
                ErrorCode::InvalidRequest,
                "the desktop opens files with the app as it activates it, which takes \
                 `dbusActivate`: without it, put them in `argv`"
                    .to_owned(),
            ));
        }
        self.starting.set(true);
        let number = self
            .start_launch(&params, started.checked_add(timeout).unwrap_or(started))
            .await;
        self.starting.set(false);
        let number = number?;
        let activation = match &params.dbus_activate {
            Some(app_id) => Some(self.with_launch(number, |launch| {
                let uris = open_uris(&launch.home(), params.open.as_deref().unwrap_or_default())
                    .map_err(|why| (ErrorCode::InvalidRequest, why))?;
                launch
                    .portal()
                    .map(|portal| portal.activate(app_id.clone(), uris))
            })??),
            None => None,
        };
        let ready = self.wait_for(timeout.saturating_sub(started.elapsed()), || {
            if let Some(failure) = self.exit_failure(number) {
                return Err(failure);
            }
            self.ready(number)
        });
        // An app the desktop activates fails as soon as its activation does.
        let ready = match activation {
            None => ready.await,
            Some(answer) => {
                let failed = async {
                    match answer.await {
                        Ok(Ok(())) => std::future::pending().await,
                        Ok(Err(why)) => self.launch_failed(ErrorCode::AppExited, &why),
                        Err(Canceled) => self.unanswered(number, Launch::portal_gone),
                    }
                };
                match select(pin!(ready), pin!(failed)).await {
                    Either::Left((ready, _)) => ready,
                    Either::Right((failure, _)) => {
                        Err(self.exit_failure(number).unwrap_or(failure))
                    }
                }
            }
        };
        let failure = match ready {
            Ok(Some(launched)) => return Ok(launched),
            Ok(None) => {
                let what = match params.compositor.unwrap_or_default() {
                    protocol::CompositorKind::Automation => "the app's window did not show",
                    protocol::CompositorKind::Mutter => "Mutter did not show the app's first frame",
                };
                let reason = format!("{what} in {} seconds", timeout.as_secs_f32());
                self.launch_failed(ErrorCode::Timeout, &reason)
            }
            Err(failure) => failure,
        };
        self.end_launch();
        Err(failure)
    }

    /// Why the launch `number` failed, once its app has exited.
    fn exit_failure(&self, number: u32) -> Option<Failure> {
        let exit = self.exit.borrow();
        let exit = exit.as_ref().filter(|exit| exit.launch == number)?;
        let reason = format!("the app exited with {}", exit.status);
        Some(self.launch_failed(ErrorCode::AppExited, &reason))
    }

    /// Does what a person does, in order, and lets go of what it pressed if
    /// it fails.
    async fn act(&self, number: u32, params: ActParams) -> Result<Empty, Failure> {
        self.with_headless(number, |headless| {
            if let Some(mut recording) = self.recording_of(number) {
                recording.on_input(&headless.compositor);
            }
        })?;
        for action in params.actions {
            if let Err(failure) = self.act_once(number, action, params.window).await {
                let _ = self.with_headless(number, |headless| headless.compositor.release_all());
                return Err(failure);
            }
        }
        Ok(Empty {})
    }

    /// Does one action: input, each at its time, stamped with that time, not
    /// the time it is sent at; or a wait; or the desktop's action.
    async fn act_once(
        &self,
        number: u32,
        action: protocol::Action,
        window: Option<protocol::WindowId>,
    ) -> Result<(), Failure> {
        let step = self
            .with_headless(number, |headless| {
                actions::step(action, headless.compositor.free_finger())
            })?
            .map_err(|why| (ErrorCode::InvalidAction, why))?;
        match step {
            Step::Input(inputs) => {
                let start = self.with_headless(number, |headless| headless.compositor.now())?;
                for Timed { at, input } in inputs {
                    let time = start + at;
                    let now = self.with_headless(number, |headless| headless.compositor.now())?;
                    if let Some(wait) = time.checked_sub(now) {
                        self.sleep(number, wait).await?;
                    }
                    self.with_headless(number, |headless| {
                        actions::perform(headless, &input, window, time)
                    })??;
                }
                Ok(())
            }
            Step::Wait(duration) => self.sleep(number, duration).await,
            Step::FocusMoved => {
                let moved = self
                    .wait_for(FOCUS_MOVE_TIMEOUT, || {
                        self.with_headless(number, |headless| {
                            take_focus_move(headless).then_some(())
                        })
                    })
                    .await?;
                moved.ok_or_else(|| {
                    (
                        ErrorCode::Timeout,
                        format!(
                            "the keyboard's focus did not move in {} seconds",
                            FOCUS_MOVE_TIMEOUT.as_secs()
                        ),
                    )
                })
            }
            Step::Desktop(action) => {
                let answer = self.with_launch(number, |launch| ask_portal(launch, action))??;
                match answer.await {
                    Ok(done) => done.map_err(|why| (ErrorCode::InvalidAction, why)),
                    Err(Canceled) => Err(self.unanswered(number, Launch::portal_gone)),
                }
            }
            Step::LowMemoryWarning(level) => {
                // low-memory-monitor warns, and the portal passes the warning
                // on, as it does for a sandboxed app.
                let (warned, passed_on) = self.with_launch(number, |launch| {
                    let pid = launch.app.pid();
                    (
                        launch.low_memory.warn(pid, level),
                        launch
                            .portal
                            .as_ref()
                            .map(|portal| portal.pass_on_low_memory_warning(pid, level)),
                    )
                })?;
                warned.await.map_err(|why| (ErrorCode::Desktop, why))?;
                let Some(passed_on) = passed_on else {
                    return Ok(());
                };
                match passed_on.await {
                    Ok(done) => done.map_err(|why| (ErrorCode::Portal, why)),
                    Err(Canceled) => Err(self.unanswered(number, Launch::portal_gone)),
                }
            }
            Step::Copy(text) => {
                self.with_headless(number, |headless| headless.compositor.copy(&text))
            }
        }
    }

    /// Waits until the app has settled, or until its time is up, and says
    /// whether it has, with the errors it logged.
    async fn settle(&self, number: u32, timeout_ms: Option<u32>) -> Result<Settlement, Failure> {
        let mut settling = self.with_headless(number, |headless| {
            Settling::start(&mut headless.compositor, timeout_ms)
        })?;
        loop {
            match self.with_headless(number, |headless| settling.check(&mut headless.compositor))? {
                Check::Over(mut settlement) => {
                    settlement.errors = self.log.borrow_mut().take_errors(false);
                    self.with_headless(number, |headless| {
                        if let Some(mut recording) = self.recording_of(number) {
                            recording.on_settled(&headless.compositor);
                        }
                    })?;
                    return Ok(settlement);
                }
                Check::Again(wait) => {
                    select(self.changes.next(), Sleep::new(&self.handle, wait)).await;
                }
            }
        }
    }

    async fn screenshot(
        &self,
        number: u32,
        params: ScreenshotParams,
    ) -> Result<Screenshot, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        self.with_headless(number, |headless| {
            screenshot(&headless.compositor, &params, settle)
        })?
    }

    /// Starts recording, once the app has settled.
    async fn record(&self, number: u32, params: RecordParams) -> Result<Settlement, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        if self.recording.borrow().is_some() {
            return Err((
                ErrorCode::Recording,
                "a recording runs already: `stopRecording` ends it".to_owned(),
            ));
        }
        let recording = self.with_headless(number, |headless| {
            Recording::start(
                &headless.compositor,
                number,
                params.area,
                params.window,
                params.idle.unwrap_or_default(),
                std::path::Path::new(&params.file),
            )
        })??;
        *self.recording.borrow_mut() = Some(recording);
        Ok(settle)
    }

    /// Ends the recording, and replies once its video is encoded.
    async fn stop_recording(&self) -> Result<Recorded, Failure> {
        let recording = self
            .recording
            .take()
            .ok_or_else(|| (ErrorCode::Recording, "no recording runs".to_owned()))?;
        let encoded = {
            let launch = self.launch.borrow();
            let compositor = launch
                .as_ref()
                .filter(|launch| launch.number == recording.launch)
                .and_then(|launch| match &launch.server {
                    Server::Automation(headless) => Some(&headless.compositor),
                    Server::Mutter { .. } => None,
                });
            recording.finish(compositor)
        };
        encoded.await.unwrap_or_else(|Canceled| {
            Err((
                ErrorCode::Internal,
                "the recording's encoding ended without an answer".to_owned(),
            ))
        })
    }

    /// The recording of the launch `number`, if one runs.
    pub(crate) fn recording_of(&self, number: u32) -> Option<std::cell::RefMut<'_, Recording>> {
        std::cell::RefMut::filter_map(self.recording.borrow_mut(), |recording| {
            recording
                .as_mut()
                .filter(|recording| recording.launch == number)
        })
        .ok()
    }

    /// The app's accessibility tree, read on the accessibility thread, with
    /// what the app announced since it started.
    async fn tree(&self, number: u32, params: TreeParams) -> Result<Tree, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        let answer = self.with_launch(number, |launch| {
            launch
                .accessibility()
                .map(|accessibility| accessibility.read_tree(launch.app.pid()))
        })??;
        let application = match answer.await {
            Ok(tree) => tree.map_err(|why| (ErrorCode::Accessibility, why))?,
            Err(Canceled) => return Err(self.unanswered(number, Launch::accessibility_gone)),
        };
        let announcements = self.with_launch(number, |launch| {
            launch.accessibility().map(Accessibility::announcements)
        })??;
        let tree = AccessibilityTree {
            application: *application,
            announcements,
        };
        Ok(match params.format {
            TreeFormat::Json => Tree {
                json: Some(tree),
                text: None,
                settle,
            },
            TreeFormat::Text => Tree {
                json: None,
                text: Some(text::render(&tree)),
                settle,
            },
        })
    }

    async fn windows(&self, number: u32, params: SettleParams) -> Result<Windows, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        self.with_headless(number, |headless| {
            let compositor = &headless.compositor;
            let windows = compositor
                .windows()
                .into_iter()
                .filter_map(|window| window_info(compositor, window))
                .collect();
            Windows { windows, settle }
        })
    }

    /// What the app shows on the desktop, read on the portal's thread.
    async fn desktop(
        &self,
        number: u32,
        params: SettleParams,
    ) -> Result<protocol::Desktop, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        let answer = self.with_launch(number, |launch| {
            launch.portal().map(|portal| portal.read(launch.app.pid()))
        })??;
        let shown = match answer.await {
            Ok(shown) => shown.map_err(|why| (ErrorCode::Portal, why))?,
            Err(Canceled) => return Err(self.unanswered(number, Launch::portal_gone)),
        };
        let mut file_chooser = shown.file_chooser;
        // The directory it starts in, in the app's home as `chooseFiles`
        // takes it, as the home is the launch's.
        if let Some(dialog) = &mut file_chooser {
            let home = self.with_launch(number, |launch| launch.home())?;
            let in_home = dialog
                .current_folder
                .as_deref()
                .and_then(|folder| std::path::Path::new(folder).strip_prefix(&home).ok());
            if let Some(relative) = in_home {
                dialog.current_folder = Some(format!("~/{}", relative.display()));
            }
        }
        Ok(protocol::Desktop {
            notifications: shown.notifications,
            file_chooser,
            settle,
        })
    }

    /// What the clipboard holds, with the text the app writes, once it has.
    async fn clipboard(&self, number: u32, params: SettleParams) -> Result<Clipboard, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        let held = self.with_headless(number, |headless| headless.compositor.clipboard())??;
        let (copied_by, types, text) = match held {
            compositor::Held::Nothing => (None, Vec::new(), None),
            compositor::Held::Copied(text) => (
                Some(ClipboardOwner::Automation),
                vec![compositor::TEXT.to_owned()],
                Some(text.to_string()),
            ),
            compositor::Held::App { types, text } => {
                let text = match text {
                    Some(written) => Some(written.await.unwrap_or_else(|Canceled| {
                        Err((
                            ErrorCode::Internal,
                            "the clipboard's reading ended without an answer".to_owned(),
                        ))
                    })?),
                    None => None,
                };
                (Some(ClipboardOwner::App), types, text)
            }
        };
        Ok(Clipboard {
            copied_by,
            types,
            text,
            settle,
        })
    }

    async fn cursor(&self, number: u32, params: SettleParams) -> Result<Cursor, Failure> {
        let settle = self.settle(number, params.timeout_ms).await?;
        self.with_headless(number, |headless| Cursor {
            name: headless.compositor.cursor_name(),
            settle,
        })
    }

    /// Asks the app's windows to close, or, on Mutter, the app to end, or
    /// ends the session, and waits for it to exit, until the deadline, when
    /// it kills it.
    async fn close(&self, number: u32, params: CloseParams) -> Result<Exited, Failure> {
        let timeout = params
            .timeout_ms
            .map_or(CLOSE_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        self.with_launch(number, |launch| {
            if params.logout == Some(true) {
                if !launch.portal()?.end_session(timeout) {
                    return Err(launch.portal_gone());
                }
            } else {
                match &mut launch.server {
                    Server::Automation(headless) => headless.compositor.close_windows(),
                    Server::Mutter { .. } => launch.app.terminate(),
                }
            }
            Ok(())
        })??;
        if let Some(exited) = self.wait_for(timeout, || self.exit_of(number)).await? {
            return Ok(exited);
        }
        // It stays open, as an app whose dialog keeps its window open does:
        // it is killed, unless it has just gone, and `close` replies once it
        // has.
        let _ = self.with_launch(number, |launch| {
            launch.killed = true;
            launch.app.kill();
        });
        let exited = self
            .wait_for(Duration::MAX, || self.exit_of(number))
            .await?;
        exited.ok_or_else(|| {
            (
                ErrorCode::Internal,
                "the killed app never exited".to_owned(),
            )
        })
    }

    /// Waits until the app that runs exits, however it does.
    async fn wait_exit(&self) -> Result<Exited, Failure> {
        let Some(number) = self.running() else {
            // The last launch's app, which has exited already, as one that
            // ended itself does.
            return match self.exit.borrow().as_ref() {
                Some(exit) if exit.launch == self.launches.get() => Ok(exit.exited.clone()),
                _ => Err((ErrorCode::NotRunning, "no app runs".to_owned())),
            };
        };
        let exited = self
            .wait_for(Duration::MAX, || self.exit_of(number))
            .await?;
        exited.ok_or_else(|| (ErrorCode::Internal, "the app never exited".to_owned()))
    }

    /// How the app of the launch `number` exited, once it has; a failure
    /// if the launch ended otherwise.
    fn exit_of(&self, number: u32) -> Result<Option<Exited>, Failure> {
        if let Some(exit) = self.exit.borrow().as_ref()
            && exit.launch == number
        {
            return Ok(Some(exit.exited.clone()));
        }
        self.with_launch(number, |_| None)
    }

    /// The marks the last launch's app made, from a point on.
    fn marks(&self, params: &MarksParams) -> Result<MarkList, Failure> {
        let profiler = self.profiler.borrow();
        let Some(profiler) = profiler.as_ref() else {
            return Err(if self.launches.get() == 0 {
                (ErrorCode::NotRunning, "no app has run".to_owned())
            } else {
                (
                    ErrorCode::Profiler,
                    "the app was launched without `profile`".to_owned(),
                )
            });
        };
        #[allow(clippy::cast_precision_loss)]
        let us = |ns: i64| ns as f64 / 1000.0;
        let read = profiler.marks(usize::try_from(params.from).unwrap_or(usize::MAX));
        let marks = read
            .marks
            .into_iter()
            .map(|mark| Mark {
                pid: mark.pid,
                group: mark.group,
                name: mark.name,
                message: mark.message,
                at_us: us(mark.time_ns),
                duration_us: us(mark.duration_ns),
            })
            .collect();
        Ok(MarkList {
            marks,
            start: read.start as u64,
            end: read.end as u64,
        })
    }

    fn logs(&self, params: &LogsParams) -> LogText {
        let log = self.log.borrow();
        let (text, start) = log.text_from(params.from);
        LogText {
            text,
            start,
            end: log.end(),
        }
    }

    /// Waits until the app logs a text, from a point of its log on.
    async fn wait_log(&self, params: WaitLogParams) -> Result<LogFound, Failure> {
        let number = self.running();
        let timeout = params
            .timeout_ms
            .map_or(WAIT_LOG_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let text = &params.text;
        let found = self
            .wait_for(timeout, || {
                if let Some(end) = self.log.borrow().find(text, params.from) {
                    return Ok(Some(LogFound { end }));
                }
                match number {
                    None => Err((
                        ErrorCode::NotRunning,
                        format!("no app runs, and its log has no \"{text}\""),
                    )),
                    Some(number) if self.running() != Some(number) => Err((
                        ErrorCode::AppExited,
                        format!("the app exited without logging \"{text}\""),
                    )),
                    Some(_) => Ok(None),
                }
            })
            .await?;
        found.ok_or_else(|| {
            (
                ErrorCode::Timeout,
                format!(
                    "the app did not log \"{text}\" in {} seconds",
                    timeout.as_secs_f32()
                ),
            )
        })
    }
}

/// Says the protocol's version, and the automation tool's.
fn hello() -> Hello {
    Hello {
        protocol: protocol::PROTOCOL_VERSION,
        automation: env!("CARGO_PKG_VERSION").to_owned(),
    }
}

/// A screenshot of what `params` asks for, as PNG.
fn screenshot(
    compositor: &Compositor,
    params: &ScreenshotParams,
    settle: Settlement,
) -> Result<Screenshot, Failure> {
    let area = match params.area {
        CaptureArea::Window => Area::Window(
            compositor
                .window_or_main(params.window)
                .map_err(|message| (ErrorCode::NoWindow, message))?,
        ),
        CaptureArea::Screen if params.window.is_some() => {
            return Err((
                ErrorCode::InvalidRequest,
                "a screenshot of the screen shows every window: `window` is for `area: window`"
                    .to_owned(),
            ));
        }
        CaptureArea::Screen => Area::Screen,
    };
    let image = compositor::capture(compositor, area).map_err(|error| match error {
        CaptureError::NoWindow => (ErrorCode::NoWindow, "the window has gone".to_owned()),
        CaptureError::Unsupported(why) => (ErrorCode::UnsupportedSurface, why),
    })?;
    let png =
        crate::png::encode(&image).map_err(|error| (ErrorCode::Internal, error.to_string()))?;
    Ok(Screenshot {
        png: BASE64_STANDARD.encode(png),
        width: u32::try_from(image.width).unwrap_or(u32::MAX),
        height: u32::try_from(image.height).unwrap_or(u32::MAX),
        settle,
    })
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

/// What a person opens with the app: URIs as they are, and the `file://` URIs
/// of paths, absolute or in the app's `home`.
fn open_uris(home: &std::path::Path, uris: &[String]) -> Result<Vec<String>, String> {
    uris.iter()
        .map(|uri| {
            if uri.starts_with('/') || uri.starts_with("~/") {
                file_uri(home, uri)
            } else {
                Ok(uri.clone())
            }
        })
        .collect()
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

/// Asks the portal to do what the desktop's `action` does, which it answers
/// as done once the app has it.
fn ask_portal(launch: &Launch, action: DesktopAction) -> Result<portal::Answer<()>, Failure> {
    let portal = launch.portal()?;
    let pid = launch.app.pid();
    Ok(match action {
        DesktopAction::Notification { id, button } => portal.press(id, button),
        DesktopAction::Open { uris } => {
            let uris =
                open_uris(&launch.home(), &uris).map_err(|why| (ErrorCode::InvalidAction, why))?;
            portal.open(pid, uris)
        }
        DesktopAction::Activate { action } => portal.activate_action(pid, action),
        DesktopAction::ChooseFiles { paths } => {
            let uris = paths
                .iter()
                .map(|path| file_uri(&launch.home(), path))
                .collect::<Result<Vec<_>, _>>()
                .map_err(|why| (ErrorCode::InvalidAction, why))?;
            portal.answer_file_chooser(pid, Some(uris))
        }
        DesktopAction::CancelFileChooser => portal.answer_file_chooser(pid, None),
        DesktopAction::ChangeSettings { settings } => portal.change_settings(pid, settings),
    })
}

/// Whether the keyboard's focus has moved to another surface than it was on
/// when last known, and if so, knows it there.
fn take_focus_move(headless: &mut Headless) -> bool {
    let focus = headless.compositor.keyboard_focus();
    if focus.is_none() || focus == headless.focus_known {
        return false;
    }
    headless.focus_known = focus;
    true
}
