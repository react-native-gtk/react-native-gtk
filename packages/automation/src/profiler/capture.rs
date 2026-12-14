//! The frames an app writes to its rings, as sysprof's capture format lays
//! them out (`sysprof-capture-types.h`), of which the automation tool reads
//! marks, and the frame a thread's collector writes last, as the thread ends:
//! a `SysprofCaptureFrame`, then, for a mark, its duration, group, name and
//! message.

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
/// The type of the frame a thread's collector writes last, which is no
/// frame type of the capture format's.
const FRAME_END: u8 = 0xFF;

/// Something the app marked: a moment, or a span from its time, in
/// nanoseconds on the monotonic clock, by the process `pid`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mark {
    pub pid: i32,
    pub time_ns: i64,
    pub duration_ns: i64,
    pub group: String,
    pub name: String,
    pub message: String,
}

/// Reads the frames of a drain, its marks into `marks`, and says whether
/// the thread that wrote them has ended. A frame that isn't whole, which a
/// writer that follows the format never leaves, ends what is read.
pub fn read_frames(mut bytes: &[u8], marks: &mut Vec<Mark>) -> bool {
    while let Some((length, frame)) = read_frame(bytes) {
        match frame {
            Frame::Mark(mark) => marks.push(mark),
            Frame::End => return true,
            Frame::Other => {}
        }
        bytes = &bytes[length..];
    }
    false
}

enum Frame {
    Mark(Mark),
    End,
    Other,
}

/// Reads the frame at the start of `bytes`, and its length, if a whole one
/// starts there.
fn read_frame(bytes: &[u8]) -> Option<(usize, Frame)> {
    let len = usize::from(u16::from_ne_bytes(field(bytes, LEN)?));
    if len < FRAME_HEADER || len > bytes.len() || !len.is_multiple_of(8) {
        return None;
    }
    let frame = &bytes[..len];
    let read = match frame[TYPE] {
        FRAME_MARK if len >= MESSAGE => Frame::Mark(Mark {
            pid: i32::from_ne_bytes(field(frame, PID)?),
            time_ns: i64::from_ne_bytes(field(frame, TIME)?),
            duration_ns: i64::from_ne_bytes(field(frame, DURATION)?),
            group: text(&frame[GROUP..GROUP + GROUP_LEN]),
            name: text(&frame[NAME..NAME + NAME_LEN]),
            message: text(&frame[MESSAGE..]),
        }),
        FRAME_END => Frame::End,
        _ => Frame::Other,
    };
    Some((len, read))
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

    /// A frame of `kind`, with the header `sysprof_collector_mark` writes.
    fn frame(kind: u8, time: i64, len: usize) -> Vec<u8> {
        let mut frame = vec![0_u8; len];
        frame[LEN..LEN + 2].copy_from_slice(&u16::try_from(len).unwrap().to_ne_bytes());
        frame[2..4].copy_from_slice(&(-1_i16).to_ne_bytes());
        frame[PID..PID + 4].copy_from_slice(&42_i32.to_ne_bytes());
        frame[TIME..TIME + 8].copy_from_slice(&time.to_ne_bytes());
        frame[TYPE] = kind;
        frame
    }

    /// A mark as `sysprof_collector_mark` writes it.
    fn mark_frame(time: i64, duration: i64, name: &str, message: &str) -> Vec<u8> {
        let mut frame = frame(
            FRAME_MARK,
            time,
            (MESSAGE + message.len() + 1).next_multiple_of(8),
        );
        frame[DURATION..DURATION + 8].copy_from_slice(&duration.to_ne_bytes());
        frame[GROUP..GROUP + 3].copy_from_slice(b"GTK");
        frame[NAME..NAME + name.len()].copy_from_slice(name.as_bytes());
        frame[MESSAGE..MESSAGE + message.len()].copy_from_slice(message.as_bytes());
        frame
    }

    fn mark(time_ns: i64, duration_ns: i64, name: &str, message: &str) -> Mark {
        Mark {
            pid: 42,
            time_ns,
            duration_ns,
            group: "GTK".to_owned(),
            name: name.to_owned(),
            message: message.to_owned(),
        }
    }

    #[test]
    fn it_reads_the_marks_and_skips_other_frames() {
        let bytes = [
            mark_frame(1_000, 250, "Event", "key-press {keyval=97}"),
            frame(9, 1_100, 32),
            mark_frame(1_200, 0, "Presented window", ""),
        ]
        .concat();
        let mut marks = Vec::new();
        assert!(!read_frames(&bytes, &mut marks));
        assert_eq!(
            marks,
            [
                mark(1_000, 250, "Event", "key-press {keyval=97}"),
                mark(1_200, 0, "Presented window", ""),
            ]
        );
    }

    #[test]
    fn it_says_when_the_thread_has_ended() {
        let bytes = [mark_frame(1, 0, "Event", ""), frame(FRAME_END, 2, 24)].concat();
        let mut marks = Vec::new();
        assert!(read_frames(&bytes, &mut marks));
        assert_eq!(marks, [mark(1, 0, "Event", "")]);
    }

    #[test]
    fn it_stops_at_a_frame_that_is_not_whole() {
        let mark = mark_frame(1, 0, "Event", "");
        let bytes = [&mark[..], &mark[..mark.len() - 8]].concat();
        let mut marks = Vec::new();
        assert!(!read_frames(&bytes, &mut marks));
        assert_eq!(marks.len(), 1);
    }
}
