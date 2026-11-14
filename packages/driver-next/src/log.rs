//! The app's log: its standard output and error, as they came, which
//! outlives its launch. The driver finds in it the errors it reports, and
//! the text `waitLog` waits for.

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
    glog || line.contains("CRITICAL") || line.contains("-WARNING **")
}

#[derive(Default)]
pub struct Log {
    bytes: Vec<u8>,
    /// Where the lines not yet looked at for errors start.
    scanned: usize,
}

impl Log {
    /// Starts again, for a new launch.
    pub fn clear(&mut self) {
        self.bytes.clear();
        self.scanned = 0;
    }

    pub fn append(&mut self, bytes: &[u8]) {
        self.bytes.extend_from_slice(bytes);
    }

    pub fn len(&self) -> usize {
        self.bytes.len()
    }

    /// The log from `from` on, as text.
    pub fn text_from(&self, from: usize) -> String {
        String::from_utf8_lossy(&self.bytes[from.min(self.bytes.len())..]).into_owned()
    }

    /// The end of the log: its last `lines` lines.
    pub fn tail(&self, lines: usize) -> String {
        let log = String::from_utf8_lossy(&self.bytes);
        let all: Vec<&str> = log.trim_end().lines().collect();
        all[all.len().saturating_sub(lines)..].join("\n")
    }

    /// Where `text` first ends in the log, from `from` on, if it is there.
    pub fn find(&self, text: &str, from: usize) -> Option<usize> {
        let haystack = self.bytes.get(from..)?;
        let needle = text.as_bytes();
        if needle.is_empty() {
            return Some(from);
        }
        haystack
            .windows(needle.len())
            .position(|window| window == needle)
            .map(|start| from + start + needle.len())
    }

    /// The errors in the lines logged since this was last asked, whole lines
    /// only, unless `all` says to take a last line not yet ended too, as the
    /// app has exited.
    pub fn take_errors(&mut self, all: bool) -> Vec<String> {
        let end = if all {
            self.bytes.len()
        } else {
            self.bytes[self.scanned..]
                .iter()
                .rposition(|&byte| byte == b'\n')
                .map_or(self.scanned, |last| self.scanned + last + 1)
        };
        let lines = String::from_utf8_lossy(&self.bytes[self.scanned..end]).into_owned();
        self.scanned = end;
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
}
