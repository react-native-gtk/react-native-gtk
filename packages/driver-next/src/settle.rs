//! Settling: waiting until the app has handled what was done to it and
//! shows the result, before a request that looks at it (`settle`,
//! `screenshot`, `window`, `windows`).
//!
//! An app that speaks `rngtk_driven_v1`, a development build of a React
//! Native GTK app, is asked, after the input sent so far, to say when it
//! has handled it: its JavaScript has run, React has committed and the
//! views have mounted, no timer is due soon and no image is loading, and
//! the frame that shows it all has reached the compositor. Its answer is
//! exact.
//!
//! Then, and for any other app alone, the compositor's own conditions: no
//! window or popup has yet to acknowledge a configure, and none of the
//! app's surfaces has committed for two of the output's refreshes, counted
//! from the last commit, the app's answer or the start, whichever is
//! latest. Whatever the app animates, GTK's transitions and libadwaita's
//! animations included, commits at each refresh.
//!
//! Settling waits for all that, or until its time is up, when it says what
//! it still waited for. The driver adds the errors the app logged. Network requests in flight are said, never waited
//! for.

use std::time::Duration;

use calloop::RegistrationToken;
use calloop::timer::{TimeoutAction, Timer};

use crate::compositor::REFRESH_PERIOD;
use crate::driver::Driver;
use crate::protocol::{Pending, Settlement};

/// How long settling waits, unless the request says.
const SETTLE_TIMEOUT: Duration = Duration::from_secs(2);
/// How many refreshes without a commit make the app still.
const QUIET_REFRESHES: u32 = 2;
/// How much sooner than the driver the app stops waiting, so that its
/// answer, and the frame before it, arrive in time.
const APP_MARGIN: Duration = Duration::from_millis(250);

/// A settling in progress.
pub struct Settling {
    /// When it started and when its time is up, on the monotonic clock.
    started: Duration,
    deadline: Duration,
    /// What the app said, if it was asked.
    app: App,
    /// The timer that checks again, once the app may be still.
    timer: Option<RegistrationToken>,
}

/// Where the app's own settling is.
enum App {
    /// It wasn't asked: it doesn't speak the protocol, or settling may not
    /// wait.
    NotAsked,
    /// It was asked, and has yet to answer.
    Asked,
    /// It answered, at that time, with what it still waited for.
    Answered(Duration, Vec<Pending>),
}

impl Driver {
    /// Starts settling, for at most `timeout_ms`. Returns the result if the
    /// app has settled already, or if it may not wait; otherwise the result
    /// comes to `on_settled`.
    pub(crate) fn start_settle(&mut self, timeout_ms: Option<u32>) -> Option<Settlement> {
        let Some(launch) = &mut self.launch else {
            // The request fails on its own, as no app runs.
            return Some(Settlement {
                settled: false,
                exact: false,
                pending: Vec::new(),
                errors: Vec::new(),
            });
        };
        let compositor = &mut launch.compositor;
        let now = compositor.now();
        let timeout = timeout_ms.map_or(SETTLE_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let app = if compositor.driven.is_bound() && !timeout.is_zero() {
            let app_timeout = timeout.saturating_sub(APP_MARGIN);
            compositor
                .driven
                .ask_settle(u32::try_from(app_timeout.as_millis()).unwrap_or(u32::MAX));
            App::Asked
        } else {
            App::NotAsked
        };
        self.settling = Some(Settling {
            started: now,
            deadline: now + timeout,
            app,
            timer: None,
        });
        self.flush();
        self.check_settle()
    }

    /// Checks again whether the app has settled, as the compositor changed
    /// or a timer fired, and goes on with the request that waited if so.
    pub(crate) fn recheck_settle(&mut self) {
        if self.settling.is_some()
            && let Some(settled) = self.check_settle()
        {
            self.on_settled(settled);
        }
    }

    /// Whether the app has settled, or its time is up: the result, and the
    /// settling ends. Otherwise, arms the timer that checks again.
    fn check_settle(&mut self) -> Option<Settlement> {
        let launch = self.launch.as_mut()?;
        let settling = self.settling.as_mut()?;
        let compositor = &mut launch.compositor;
        let now = compositor.now();

        if let App::Asked = settling.app {
            // The app answers after the commit of the frame that shows what
            // it did, if it changed anything: GTK commits nothing for a
            // frame that draws what shows already.
            if let Some(pending) = compositor.driven.settled.take() {
                settling.app = App::Answered(now, pending);
            } else if !compositor.driven.is_bound() {
                settling.app = App::NotAsked;
            }
        }
        let mut still_from = compositor.last_commit.max(settling.started);
        let mut pending = Vec::new();
        match &settling.app {
            App::NotAsked => {}
            App::Asked => pending.push(Pending::Javascript),
            App::Answered(answered, app_pending) => {
                still_from = still_from.max(*answered);
                pending.extend(app_pending);
            }
        }
        if compositor.awaits_configure_ack() {
            pending.push(Pending::Configure);
        }
        let still_at = still_from + REFRESH_PERIOD * QUIET_REFRESHES;
        if now < still_at {
            pending.push(Pending::Animation);
        }
        let settled = pending.iter().all(|pending| *pending == Pending::Network);

        if let Some(timer) = settling.timer.take() {
            self.handle.remove(timer);
        }
        if settled || now >= settling.deadline {
            let exact = matches!(settling.app, App::Answered(..));
            self.settling = None;
            return Some(Settlement {
                settled,
                exact,
                pending,
                errors: Vec::new(),
            });
        }
        // The app's answer and a configure's acknowledgment come as changes
        // of the compositor's; stillness and the deadline, on a timer.
        let wake = if now < still_at && !matches!(settling.app, App::Asked) {
            still_at.min(settling.deadline)
        } else {
            settling.deadline
        };
        let timer = Timer::from_duration(wake.saturating_sub(now));
        match self.handle.insert_source(timer, |_, (), driver| {
            if let Some(settling) = &mut driver.settling {
                settling.timer = None;
            }
            driver.recheck_settle();
            TimeoutAction::Drop
        }) {
            Ok(token) => {
                settling.timer = Some(token);
                None
            }
            Err(error) => {
                eprintln!("rngtk-driver: settling could not wait: {}", error.error);
                let exact = matches!(settling.app, App::Answered(..));
                self.settling = None;
                Some(Settlement {
                    settled: false,
                    exact,
                    pending,
                    errors: Vec::new(),
                })
            }
        }
    }

    /// Stops settling, as the app has gone.
    pub(crate) fn cancel_settle(&mut self) {
        if let Some(timer) = self.settling.take().and_then(|settling| settling.timer) {
            self.handle.remove(timer);
        }
    }
}
