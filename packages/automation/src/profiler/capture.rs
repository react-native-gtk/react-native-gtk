//! The frames an app writes to its rings, as sysprof's capture format lays
//! them out (`sysprof-capture-types.h`), of which the automation tool reads
//! marks alone: a `SysprofCaptureFrame`, then a mark's duration, group, name
//! and message.

/// A frame's header: its length, its CPU, its process, its time, its type.
const FRAME_HEADER: usize = 24;
const LEN: usize = 0;
const PID: usize = 4;
const TIME: usize = 8;
const TYPE: usize = 16;

/// A mark's fields, after the frame's header.
const DURATION: usize = 24;
const GROUP: usize = 32;
const GROUP_LEN: usize = 24;
const NAME: usize = 56;
const NAME_LEN: usize = 40;
const MESSAGE: usize = 96;

/// `SYSPROF_CAPTURE_FRAME_MARK`.
const FRAME_MARK: u8 = 10;

/// Something the app marked: a moment, or a span from its time, in
/// nanoseconds on the monotonic clock.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mark {
    pub pid: i32,
    pub time_ns: i64,
    pub duration_ns: i64,
    pub group: String,
    pub name: String,
    pub message: String,
}

/// Reads the frame at the start of `bytes`: its length, and the mark it is,
/// if it is one; or `None` if no whole frame starts there.
pub fn read_frame(bytes: &[u8]) -> Option<(usize, Option<Mark>)> {
    if bytes.len() < FRAME_HEADER {
        return None;
    }
    let len = usize::from(u16::from_ne_bytes(field(bytes, LEN)?));
    if len < FRAME_HEADER || len > bytes.len() || !len.is_multiple_of(8) {
        return None;
    }
    let frame = &bytes[..len];
    if frame[TYPE] != FRAME_MARK || len < MESSAGE {
        return Some((len, None));
    }
    let mark = Mark {
        pid: i32::from_ne_bytes(field(frame, PID)?),
        time_ns: i64::from_ne_bytes(field(frame, TIME)?),
        duration_ns: i64::from_ne_bytes(field(frame, DURATION)?),
        group: text(&frame[GROUP..GROUP + GROUP_LEN]),
        name: text(&frame[NAME..NAME + NAME_LEN]),
        message: text(&frame[MESSAGE..]),
    };
    Some((len, Some(mark)))
}

fn field<const N: usize>(bytes: &[u8], at: usize) -> Option<[u8; N]> {
    bytes.get(at..at + N)?.try_into().ok()
}

/// A string up to its first nul.
fn text(bytes: &[u8]) -> String {
    let end = bytes
        .iter()
        .position(|&byte| byte == 0)
        .unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A mark as `sysprof_collector_mark` writes it.
    fn mark_frame(time: i64, duration: i64, group: &str, name: &str, message: &str) -> Vec<u8> {
        let len = (MESSAGE + message.len() + 1).next_multiple_of(8);
        let mut frame = vec![0_u8; len];
        frame[LEN..LEN + 2].copy_from_slice(&u16::try_from(len).unwrap().to_ne_bytes());
        frame[2..4].copy_from_slice(&(-1_i16).to_ne_bytes());
        frame[PID..PID + 4].copy_from_slice(&42_i32.to_ne_bytes());
        frame[TIME..TIME + 8].copy_from_slice(&time.to_ne_bytes());
        frame[TYPE] = FRAME_MARK;
        frame[DURATION..DURATION + 8].copy_from_slice(&duration.to_ne_bytes());
        frame[GROUP..GROUP + group.len()].copy_from_slice(group.as_bytes());
        frame[NAME..NAME + name.len()].copy_from_slice(name.as_bytes());
        frame[MESSAGE..MESSAGE + message.len()].copy_from_slice(message.as_bytes());
        frame
    }

    #[test]
    fn it_reads_a_mark() {
        let frame = mark_frame(1_000, 250, "GTK", "Event", "key-press {keyval=97}");
        assert_eq!(
            read_frame(&frame),
            Some((
                frame.len(),
                Some(Mark {
                    pid: 42,
                    time_ns: 1_000,
                    duration_ns: 250,
                    group: "GTK".to_owned(),
                    name: "Event".to_owned(),
                    message: "key-press {keyval=97}".to_owned(),
                })
            ))
        );
    }

    #[test]
    fn it_skips_other_frames_and_stops_at_a_partial_one() {
        let mut frame = mark_frame(1, 0, "GTK", "Presented window", "");
        frame[TYPE] = 0xFF;
        assert_eq!(read_frame(&frame), Some((frame.len(), None)));
        assert_eq!(read_frame(&frame[..frame.len() - 8]), None);
    }
}
