//! Settling: waiting until the app has handled what was done to it and
//! shows the result, before a request that looks at it (`settle`,
//! `screenshot`, `tree`, `windows`, `desktop`, `cursor`).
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
//! it still waited for. The automation tool adds the errors the app logged. Network
//! requests in flight are said, never waited for.

use std::time::Duration;

use crate::compositor::{Compositor, REFRESH_PERIOD};
use crate::protocol::{Pending, Settlement};

/// How long settling waits, unless the request says.
const SETTLE_TIMEOUT: Duration = Duration::from_secs(2);
/// How many refreshes without a commit make the app still.
const QUIET_REFRESHES: u32 = 2;
/// How much sooner than the automation tool the app stops waiting, so that its
/// answer, and the frame before it, arrive in time.
const APP_MARGIN: Duration = Duration::from_millis(250);

/// A settling in progress.
pub struct Settling {
    /// When it started and when its time is up, on the monotonic clock.
    started: Duration,
    deadline: Duration,
    /// What the app said, if it was asked.
    host: Host,
}

/// Where the app's own settling is.
enum Host {
    /// It wasn't asked: it doesn't speak the protocol, or settling may not
    /// wait.
    NotAsked,
    /// It was asked, and has yet to answer.
    Asked,
    /// It answered, at that time, with what it still waited for.
    Answered(Duration, Vec<Pending>),
}

/// Where a settling is: over, or to check again once something changes or,
/// at the latest, after a while.
pub enum Check {
    Over(Settlement),
    Again(Duration),
}

impl Settling {
    /// Starts settling on `compositor`, for at most `timeout_ms`, asking the
    /// app if it speaks the protocol.
    pub fn start(compositor: &mut Compositor, timeout_ms: Option<u32>) -> Self {
        let now = compositor.now();
        let timeout = timeout_ms.map_or(SETTLE_TIMEOUT, |ms| Duration::from_millis(u64::from(ms)));
        let host = if compositor.driven.is_bound() && !timeout.is_zero() {
            let app_timeout = timeout.saturating_sub(APP_MARGIN);
            compositor
                .driven
                .ask_settle(u32::try_from(app_timeout.as_millis()).unwrap_or(u32::MAX));
            Host::Asked
        } else {
            Host::NotAsked
        };
        Self {
            started: now,
            deadline: now + timeout,
            host,
        }
    }

    /// Whether the app has settled, or its time is up: the result, without
    /// the errors the app logged, which the automation tool adds. Otherwise, how long
    /// until the app may be still or the time is up, unless something
    /// changes first: the app's answer and a configure's acknowledgment come
    /// as the compositor's changes.
    pub fn check(&mut self, compositor: &mut Compositor) -> Check {
        let now = compositor.now();
        if let Host::Asked = self.host {
            // The app answers after the commit of the frame that shows what
            // it did, if it changed anything: GTK commits nothing for a
            // frame that draws what shows already.
            if let Some(pending) = compositor.driven.settled.take() {
                self.host = Host::Answered(now, pending);
            } else if !compositor.driven.is_bound() {
                self.host = Host::NotAsked;
            }
        }
        let mut still_from = compositor.last_commit.max(self.started);
        let mut pending = Vec::new();
        match &self.host {
            Host::NotAsked => {}
            Host::Asked => pending.push(Pending::Javascript),
            Host::Answered(answered, host_pending) => {
                still_from = still_from.max(*answered);
                pending.extend(host_pending);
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
        if settled || now >= self.deadline {
            return Check::Over(Settlement {
                settled,
                exact: matches!(self.host, Host::Answered(..)),
                pending,
                errors: Vec::new(),
            });
        }
        let wake = if now < still_at && !matches!(self.host, Host::Asked) {
            still_at.min(self.deadline)
        } else {
            self.deadline
        };
        Check::Again(wake.saturating_sub(now))
    }
}
