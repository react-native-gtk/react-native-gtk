//! A recording's timeline: which frame of the video each of the output's
//! refreshes is, counted in refreshes, so a video at the output's 60 Hz has a
//! frame for each.
//!
//! A recording keeps what happens from the moment input starts until the app
//! settles after it as it happened. What follows, until the next input, is the
//! time whoever drives the app spends deciding what to do next: the video
//! holds it for `hold` refreshes, and leaves out the rest, unless it keeps
//! every refresh.

/// Where each refresh goes in the video.
#[derive(Debug)]
pub struct Timeline {
    /// The refresh the recording started at, the video's first frame.
    start: u64,
    /// How many refreshes after the app settles the video holds, or `None`
    /// to keep them all.
    hold: Option<u64>,
    /// How many refreshes the video has left out so far.
    left_out: u64,
    /// The refresh the app settled at, while no input has come since.
    settled_at: Option<u64>,
}

impl Timeline {
    /// A timeline from the refresh `start`, at which the app has settled, as
    /// a recording starts once it has.
    pub fn new(start: u64, hold: Option<u64>) -> Self {
        Self {
            start,
            hold,
            left_out: 0,
            settled_at: Some(start),
        }
    }

    /// The video's frame for the refresh `refresh`, or `None` if the video
    /// leaves it out.
    pub fn frame(&self, refresh: u64) -> Option<u64> {
        if let (Some(settled_at), Some(hold)) = (self.settled_at, self.hold)
            && refresh >= settled_at.saturating_add(hold)
        {
            return None;
        }
        Some(refresh.saturating_sub(self.start + self.left_out))
    }

    /// Input starts at the refresh `refresh`: the video goes on from the end
    /// of its hold.
    pub fn input(&mut self, refresh: u64) {
        if let (Some(settled_at), Some(hold)) = (self.settled_at.take(), self.hold) {
            self.left_out += refresh.saturating_sub(settled_at.saturating_add(hold));
        }
    }

    /// The app settled at the refresh `refresh`, after the input that came
    /// last.
    pub fn settled(&mut self, refresh: u64) {
        self.settled_at.get_or_insert(refresh);
    }

    /// How many frames long the video is when it ends at the refresh
    /// `refresh`: until then, or the end of its hold, at least one.
    pub fn length(&self, refresh: u64) -> u64 {
        let end = match (self.settled_at, self.hold) {
            (Some(settled_at), Some(hold)) => refresh.min(settled_at.saturating_add(hold)),
            _ => refresh,
        };
        end.saturating_sub(self.start + self.left_out).max(1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_keeps_every_refresh_while_the_app_responds() {
        let mut timeline = Timeline::new(100, Some(30));
        timeline.input(110);
        assert_eq!(timeline.frame(110), Some(10));
        assert_eq!(timeline.frame(200), Some(100));
        timeline.settled(200);
        assert_eq!(timeline.frame(229), Some(129));
        assert_eq!(timeline.length(229), 129);
    }

    #[test]
    fn it_holds_a_settled_app_then_leaves_the_rest_out() {
        let mut timeline = Timeline::new(100, Some(30));
        assert_eq!(timeline.frame(129), Some(29));
        assert_eq!(timeline.frame(130), None);
        assert_eq!(timeline.frame(1000), None);
        // The next input's refresh follows the hold's last.
        timeline.input(1000);
        assert_eq!(timeline.frame(1000), Some(30));
        assert_eq!(timeline.frame(1001), Some(31));
        timeline.settled(1010);
        assert_eq!(timeline.frame(1039), Some(69));
        assert_eq!(timeline.frame(1040), None);
        assert_eq!(timeline.length(5000), 70);
    }

    #[test]
    fn input_within_the_hold_leaves_nothing_out() {
        let mut timeline = Timeline::new(0, Some(30));
        timeline.input(10);
        assert_eq!(timeline.frame(11), Some(11));
    }

    #[test]
    fn the_app_settles_once_until_the_next_input() {
        let mut timeline = Timeline::new(0, Some(30));
        timeline.input(10);
        timeline.settled(20);
        // A request that settles again, as a screenshot does, changes nothing.
        timeline.settled(40);
        assert_eq!(timeline.frame(49), Some(49));
        assert_eq!(timeline.frame(50), None);
    }

    #[test]
    fn without_a_hold_it_keeps_every_refresh() {
        let mut timeline = Timeline::new(100, None);
        assert_eq!(timeline.frame(1000), Some(900));
        timeline.input(2000);
        timeline.settled(2010);
        assert_eq!(timeline.frame(3000), Some(2900));
        assert_eq!(timeline.length(3000), 2900);
    }

    #[test]
    fn a_video_has_at_least_a_frame() {
        let timeline = Timeline::new(100, Some(30));
        assert_eq!(timeline.length(100), 1);
    }
}
