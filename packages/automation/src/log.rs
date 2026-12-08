//! The app's log: its standard output and error, as they came, which
//! outlives its launch. The automation tool finds in it the errors it reports, and
//! the text `waitLog` waits for.
//!
//! It keeps the last `MAX_KEPT` bytes or so, as a session's app may log for
//! a day; offsets count from the log's start all the same, so an offset a
//! client kept stays good, and says so when what it points at has gone.

/// How much of the log is kept, at most, and how much goes at once when that
/// is reached.
const MAX_KEPT: usize = 16 << 20;
const DROPPED_AT_ONCE: usize = MAX_KEPT / 2;

/// What a line of the log must have to be an error: glog's errors and
/// fatal errors, which React Native's JavaScript errors are logged as, and
/// `GLib`'s criticals and warnings, from GTK, libadwaita and what is under them.
fn is_error(line: &str) -> bool {
    let glog = line.as_bytes().split_first().is_some_and(|(level, rest)| {
        matches!(level, b'E' | b'F')
            && rest.len() > 4
            && rest[..4].iter().all(u8::is_ascii_digit)
            && rest[4] == b' '
    });
    glog || line.contains("CRITICAL **") || line.contains("-WARNING **")
}

#[derive(Default)]
pub struct Log {
    /// What is kept, which starts at `dropped`.
    bytes: Vec<u8>,
    /// How much of the start of the log has gone.
    dropped: u64,
    /// Where the lines not yet looked at for errors start.
    scanned: u64,
}

impl Log {
    /// Starts again, for a new launch.
    pub fn clear(&mut self) {
        *self = Self::default();
    }

    pub fn append(&mut self, bytes: &[u8]) {
        self.bytes.extend_from_slice(bytes);
        if self.bytes.len() > MAX_KEPT {
            // At a line's start, unless the lines are that long.
            let cut = self.bytes[DROPPED_AT_ONCE..]
                .iter()
                .position(|&byte| byte == b'\n')
                .map_or(DROPPED_AT_ONCE, |newline| DROPPED_AT_ONCE + newline + 1);
            self.bytes.drain(..cut);
            self.dropped += cut as u64;
            // Errors in what went go unsaid.
            self.scanned = self.scanned.max(self.dropped);
        }
    }

    /// Where the log ends.
    pub fn end(&self) -> u64 {
        self.dropped + self.bytes.len() as u64
    }

    /// Where `offset` is in what is kept, from its start if it has gone.
    fn index(&self, offset: u64) -> usize {
        usize::try_from(offset.saturating_sub(self.dropped))
            .unwrap_or(usize::MAX)
            .min(self.bytes.len())
    }

    /// The log from `from` on, as text, and where that text starts: later
    /// than `from` if what was there has gone.
    pub fn text_from(&self, from: u64) -> (String, u64) {
        let start = from.max(self.dropped).min(self.end());
        let text = String::from_utf8_lossy(&self.bytes[self.index(start)..]).into_owned();
        (text, start)
    }

    /// The end of the log: its last `lines` lines, read back from its end.
    pub fn tail(&self, lines: usize) -> String {
        if lines == 0 {
            return String::new();
        }
        let bytes = self.bytes.trim_ascii_end();
        let start = bytes
            .iter()
            .enumerate()
            .rev()
            .filter(|&(_, &byte)| byte == b'\n')
            .nth(lines - 1)
            .map_or(0, |(newline, _)| newline + 1);
        String::from_utf8_lossy(&bytes[start..]).into_owned()
    }

    /// Where `text` first ends in the log, from `from` on, if it is there.
    pub fn find(&self, text: &str, from: u64) -> Option<u64> {
        if from > self.end() {
            return None;
        }
        let start = self.index(from);
        let needle = text.as_bytes();
        if needle.is_empty() {
            return Some(from.max(self.dropped));
        }
        self.bytes[start..]
            .windows(needle.len())
            .position(|window| window == needle)
            .map(|found| self.dropped + (start + found + needle.len()) as u64)
    }

    /// The errors in the lines logged since this was last asked, whole lines
    /// only, unless `all` says to take a last line not yet ended too, as the
    /// app has exited.
    pub fn take_errors(&mut self, all: bool) -> Vec<String> {
        let start = self.index(self.scanned);
        let end = if all {
            self.bytes.len()
        } else {
            self.bytes[start..]
                .iter()
                .rposition(|&byte| byte == b'\n')
                .map_or(start, |last| start + last + 1)
        };
        let lines = String::from_utf8_lossy(&self.bytes[start..end]).into_owned();
        self.scanned = self.dropped + end as u64;
        lines
            .lines()
            .filter(|line| is_error(line))
            .map(str::to_owned)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_are_reported_once_and_only_whole_lines() {
        let mut log = Log::default();
        log.append(
            b"I1114 10:00:00 info\n\
              I1114 10:00:00 pressure level: TRIM_MEMORY_RUNNING_CRITICAL\n\
              E1114 10:00:01 ReactNativeJS: TypeError: x is undefined\n\
              (host-tests:12): Gtk-CRITICAL **: gtk_widget_show: assertion\n\
              (host-tests:12): Gtk-WARNING **: a warning\n\
              Each line\nE1114 half",
        );
        assert_eq!(
            log.take_errors(false),
            [
                "E1114 10:00:01 ReactNativeJS: TypeError: x is undefined",
                "(host-tests:12): Gtk-CRITICAL **: gtk_widget_show: assertion",
                "(host-tests:12): Gtk-WARNING **: a warning",
            ]
        );
        assert_eq!(log.take_errors(false), Vec::<String>::new());
        log.append(b" a line");
        assert_eq!(log.take_errors(true), ["E1114 half a line"]);
        assert_eq!(log.take_errors(true), Vec::<String>::new());
    }

    #[test]
    fn text_is_found_after_where_the_last_was() {
        let mut log = Log::default();
        log.append(b"ready\nloaded\nloaded\n");
        let first = log.find("loaded", 0).unwrap();
        assert_eq!(first, 12);
        assert_eq!(log.find("loaded", first), Some(19));
        assert_eq!(log.find("loaded", 19), None);
        assert_eq!(log.find("ready", 50), None);
    }

    #[test]
    fn its_tail_is_its_last_lines() {
        let mut log = Log::default();
        assert_eq!(log.tail(2), "");
        log.append(b"one\ntwo\nthree\n\n");
        assert_eq!(log.tail(2), "two\nthree");
        assert_eq!(log.tail(5), "one\ntwo\nthree");
        assert_eq!(log.tail(0), "");
    }

    #[test]
    fn a_long_log_keeps_its_end_and_its_offsets() {
        let mut log = Log::default();
        let line = format!("{}\n", "x".repeat(99));
        for _ in 0..=(MAX_KEPT / line.len()) {
            log.append(line.as_bytes());
        }
        log.append(b"the end\n");
        let end = log.end();
        assert!(log.bytes.len() <= MAX_KEPT);
        assert!(log.dropped > 0);
        assert_eq!(log.dropped % line.len() as u64, 0, "it drops whole lines");
        assert_eq!(log.find("the end", 0), Some(end - 1));
        let (text, start) = log.text_from(0);
        assert_eq!(start, log.dropped);
        assert!(text.ends_with("the end\n"));
        assert_eq!(log.text_from(end - 3), ("nd\n".to_owned(), end - 3));
    }
}
