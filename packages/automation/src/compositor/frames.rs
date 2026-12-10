//! The output's refreshes: when the compositor tells clients their frames
//! have shown. It refreshes at 60 Hz, as Weston's headless output does, but
//! only while something asks it to, a commit or a commit timer, and never
//! while the app is idle. On each refresh it lets through the commits that
//! waited for it (fifo-v1 barriers, commit-timing-v1 timers), then sends
//! frame callbacks and presentation feedback to every mapped surface.

use std::collections::HashMap;
use std::time::Duration;

use smithay::desktop::utils::OutputPresentationFeedback;
use smithay::reexports::wayland_protocols::wp::presentation_time::server::wp_presentation_feedback;
use smithay::reexports::wayland_server::{Client, Resource};
use smithay::utils::{Clock, Monotonic, Time};
use smithay::wayland::commit_timing::CommitTimerBarrierStateUserData;
use smithay::wayland::compositor::CompositorHandler;
use smithay::wayland::fifo::FifoBarrierCachedState;
use smithay::wayland::presentation::Refresh;

use super::Compositor;

/// How long a refresh lasts, at 60 Hz.
pub const REFRESH_PERIOD: Duration = Duration::from_nanos(1_000_000_000 / 60);

/// When the output refreshes.
pub struct FrameClock {
    clock: Clock<Monotonic>,
    /// When the output started, which refreshes are counted from.
    started: Time<Monotonic>,
    /// Whether a refresh is due, as something committed since the last.
    requested: bool,
    /// The refreshes so far, which presentation feedback counts.
    sequence: u64,
}

impl FrameClock {
    pub fn new() -> Self {
        let clock = Clock::new();
        let started = clock.now();
        Self {
            clock,
            started,
            requested: false,
            sequence: 0,
        }
    }

    /// Asks for a refresh, as a commit does.
    pub fn request_frame(&mut self) {
        self.requested = true;
    }

    /// The monotonic clock, now.
    pub fn now(&self) -> Time<Monotonic> {
        self.clock.now()
    }

    /// How long until the next refresh, on the output's 60 Hz from its start.
    pub fn until_next_refresh(&self) -> Duration {
        let since_start = Duration::from(self.now()).saturating_sub(Duration::from(self.started));
        let period = REFRESH_PERIOD.as_nanos();
        let into_period = since_start.as_nanos() % period;
        Duration::from_nanos(
            u64::try_from(period - into_period).expect("a refresh period fits in nanoseconds"),
        )
    }

    /// Whether a refresh is due.
    pub fn is_requested(&self) -> bool {
        self.requested
    }

    /// The refresh `time` falls in: how many refresh periods passed from the
    /// output's start until it, counting from 0. A refresh, which runs at the
    /// start of its period or a little after, falls in its own.
    pub fn refresh_at(&self, time: Duration) -> u64 {
        let since_start = time.saturating_sub(Duration::from(self.started));
        u64::try_from(since_start.as_nanos() / REFRESH_PERIOD.as_nanos())
            .expect("an output runs for fewer refreshes than fit in 64 bits")
    }
}

impl Compositor {
    /// Refreshes the output: lets through the commits waiting for it, and
    /// tells each mapped surface its frame has shown. Returns whether another
    /// refresh is due: something committed meanwhile, or a commit timer waits
    /// for a later one.
    pub fn refresh(&mut self) -> bool {
        self.frame_clock.requested = false;
        let now = self.frame_clock.now();
        self.release_waiting_commits(now);

        let output = self.output.clone();
        let primary = |_: &_, _: &_| Some(output.clone());
        let mut feedback = OutputPresentationFeedback::new(&self.output);
        for window in self.space.elements() {
            window.send_frame(&self.output, now, None, primary);
            window.take_presentation_feedback(&mut feedback, primary, |_, _| {
                wp_presentation_feedback::Kind::empty()
            });
        }
        feedback.presented(
            now,
            Refresh::Fixed(REFRESH_PERIOD),
            self.frame_clock.sequence,
            wp_presentation_feedback::Kind::empty(),
        );
        self.frame_clock.sequence += 1;

        self.frame_clock.requested || self.has_commit_timers()
    }

    /// Signals the fifo barriers and the commit timers due by `now`, and lets
    /// the commits that waited for them through.
    fn release_waiting_commits(&mut self, now: Time<Monotonic>) {
        let mut clients: HashMap<_, Client> = HashMap::new();
        for window in self.space.elements() {
            window.with_surfaces(|surface, states| {
                let mut released = false;
                if let Some(timers) = states.data_map.get::<CommitTimerBarrierStateUserData>()
                    && let Ok(mut timers) = timers.lock()
                {
                    released |= timers.signal_until(now);
                }
                if let Some(barrier) = states
                    .cached_state
                    .get::<FifoBarrierCachedState>()
                    .current()
                    .barrier
                    .take()
                {
                    barrier.signal();
                    released = true;
                }
                if released && let Some(client) = surface.client() {
                    clients.insert(client.id(), client);
                }
            });
        }
        let dh = self.display_handle.clone();
        for client in clients.into_values() {
            self.client_compositor_state(&client)
                .blocker_cleared(self, &dh);
        }
    }

    /// Whether a mapped surface has a commit waiting for a later refresh.
    fn has_commit_timers(&self) -> bool {
        let mut waiting = false;
        for window in self.space.elements() {
            window.with_surfaces(|_, states| {
                if let Some(timers) = states.data_map.get::<CommitTimerBarrierStateUserData>()
                    && let Ok(timers) = timers.lock()
                {
                    waiting |= timers.next_deadline().is_some();
                }
            });
        }
        waiting
    }
}
