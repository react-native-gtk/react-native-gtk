//! Settling: waiting until the app has handled what was done to it and
//! shows the result, before a request that looks at it (`settle`,
//! `screenshot`, `window`, `windows`).
//!
//! As the compositor sees it, an app has settled when no window or popup
//! has yet to acknowledge a configure, and none of its surfaces has
//! committed for two of the output's refreshes, counted from the last
//! commit or from when settling started, whichever is later: whatever it
//! animates, GTK's transitions and libadwaita's animations included, commits
//! at each refresh. Settling waits until then, or until its time is up,
//! when it says what it still waited for.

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

/// A settling in progress.
pub struct Settling {
    /// When it started and when its time is up, on the monotonic clock.
    started: Duration,
    deadline: Duration,
    /// The timer that checks again, once the app may be still.
    timer: Option<RegistrationToken>,
}

impl Driver {
    /// Starts settling, for at most `timeout_ms`. Returns the result if the
    /// app has settled already, or if it may not wait; otherwise the result
    /// comes to `on_settled`.
    pub(crate) fn start_settle(&mut self, timeout_ms: Option<u32>) -> Option<Settlement> {
        let Some(launch) = &self.launch else {
            // The request fails on its own, as no app runs.
            return Some(Settlement {
                settled: false,
                exact: false,
                pending: Vec::new(),
            });
        };
        let now = launch.compositor.now();
        let timeout = timeout_ms.map_or(SETTLE_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        self.settling = Some(Settling {
            started: now,
            deadline: now + timeout,
            timer: None,
        });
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
        let launch = self.launch.as_ref()?;
        let settling = self.settling.as_mut()?;
        let compositor = &launch.compositor;
        let now = compositor.now();
        let still_at =
            compositor.last_commit.max(settling.started) + REFRESH_PERIOD * QUIET_REFRESHES;
        let mut pending = Vec::new();
        if compositor.awaits_configure_ack() {
            pending.push(Pending::Configure);
        }
        if now < still_at {
            pending.push(Pending::Animation);
        }
        if let Some(timer) = settling.timer.take() {
            self.handle.remove(timer);
        }
        if pending.is_empty() || now >= settling.deadline {
            self.settling = None;
            return Some(Settlement {
                settled: pending.is_empty(),
                exact: false,
                pending,
            });
        }
        // A configure's acknowledgment comes as a change of the
        // compositor's; stillness and the deadline, on a timer.
        let wake = if now < still_at {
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
                self.settling = None;
                Some(Settlement {
                    settled: false,
                    exact: false,
                    pending,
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
