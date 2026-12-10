//! A recording's frames until it ends, in a file beside its video: each
//! compressed with LZ4 on a thread of its own as it comes, which an app's
//! frames, mostly flat colors, make many times smaller, fast enough to keep up
//! with the output's refreshes, so recording leaves the machine to the app.
//!
//! The file is the frames one after the other: each the video's frame it
//! starts at, a little-endian `u64`, how long it is compressed, a `u32`, and
//! its pixels, compressed: premultiplied `0xAARRGGBB` words, little-endian, so
//! bytes in `BGRA` order.

use std::fs::File;
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::thread::JoinHandle;

/// How many frames may wait for the thread that compresses them: what an
/// animation's start sends at once. A recording that sends more waits.
const WAITING_FRAMES: usize = 8;

/// A frame: the video's frame it starts at, and its pixels.
pub struct Frame {
    pub index: u64,
    pub pixels: Vec<u32>,
}

/// Writes a recording's frames to its file, on a thread of its own.
pub struct Writer {
    frames: SyncSender<Frame>,
    /// The memory of frames it has written, for the next frames.
    spare: Receiver<Vec<u32>>,
    thread: JoinHandle<io::Result<()>>,
}

impl Writer {
    /// Starts writing to a file at `path`, in place of any there, which a
    /// recording that never ended left.
    ///
    /// # Errors
    ///
    /// If the file can't be made, or the thread started.
    pub fn create(path: &Path) -> io::Result<Self> {
        let file = BufWriter::new(File::create(path)?);
        let (frames, received) = sync_channel(WAITING_FRAMES);
        let (give_back, spare) = sync_channel(WAITING_FRAMES);
        let thread = std::thread::Builder::new()
            .name("recording".to_owned())
            .spawn(move || write(file, &received, &give_back))?;
        Ok(Self {
            frames,
            spare,
            thread,
        })
    }

    /// Memory for a frame: a written frame's, or none yet.
    pub fn spare_pixels(&self) -> Vec<u32> {
        self.spare.try_recv().unwrap_or_default()
    }

    /// Writes a frame, once the frames before it leave room.
    ///
    /// # Errors
    ///
    /// If writing failed: `finish` says why.
    pub fn push(&self, frame: Frame) -> Result<(), ()> {
        self.frames.send(frame).map_err(drop)
    }

    /// Writes what is left, and closes the file.
    ///
    /// # Errors
    ///
    /// If a frame couldn't be written.
    pub fn finish(self) -> io::Result<()> {
        drop(self.frames);
        self.thread
            .join()
            .unwrap_or_else(|_| Err(io::Error::other("the recording's thread panicked")))
    }
}

/// Compresses and writes each frame, and gives its memory back.
fn write(
    mut file: BufWriter<File>,
    frames: &Receiver<Frame>,
    give_back: &SyncSender<Vec<u32>>,
) -> io::Result<()> {
    let mut bytes = Vec::new();
    let mut compressed = Vec::new();
    for Frame { index, pixels } in frames {
        bytes.clear();
        bytes.extend(pixels.iter().flat_map(|pixel| pixel.to_le_bytes()));
        compressed.resize(lz4_flex::block::get_maximum_output_size(bytes.len()), 0);
        let length =
            lz4_flex::block::compress_into(&bytes, &mut compressed).map_err(io::Error::other)?;
        let length32 = u32::try_from(length)
            .map_err(|_| io::Error::other("a frame is too large to record"))?;
        file.write_all(&index.to_le_bytes())?;
        file.write_all(&length32.to_le_bytes())?;
        file.write_all(&compressed[..length])?;
        // The recording makes new memory if this is full.
        let _ = give_back.try_send(pixels);
    }
    file.into_inner()
        .map_err(io::IntoInnerError::into_error)?
        .sync_all()
}

/// Reads a recording's frames back, one after the other.
pub struct Reader {
    file: BufReader<File>,
    path: PathBuf,
    /// The size of a frame's pixels, in bytes.
    frame_length: usize,
    compressed: Vec<u8>,
}

impl Reader {
    /// Reads the frames at `path`, each `frame_length` bytes.
    ///
    /// # Errors
    ///
    /// If the file can't be opened.
    pub fn open(path: &Path, frame_length: usize) -> io::Result<Self> {
        Ok(Self {
            file: BufReader::new(File::open(path)?),
            path: path.to_owned(),
            frame_length,
            compressed: Vec::new(),
        })
    }

    /// The next frame's index, with its pixels' bytes in `pixels`, or `None`
    /// at the end.
    ///
    /// # Errors
    ///
    /// If the file can't be read, or ends inside a frame.
    pub fn next_into(&mut self, pixels: &mut Vec<u8>) -> io::Result<Option<u64>> {
        let mut index = [0; 8];
        match self.file.read_exact(&mut index) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
            Err(error) => return Err(error),
        }
        let mut length = [0; 4];
        self.file.read_exact(&mut length)?;
        let length = usize::try_from(u32::from_le_bytes(length)).map_err(io::Error::other)?;
        self.compressed.resize(length, 0);
        self.file.read_exact(&mut self.compressed)?;
        pixels.resize(self.frame_length, 0);
        let decompressed = lz4_flex::block::decompress_into(&self.compressed, pixels)
            .map_err(|error| io::Error::other(format!("{}: {error}", self.path.display())))?;
        if decompressed != self.frame_length {
            return Err(io::Error::other(format!(
                "{}: a frame has {decompressed} bytes, not {}",
                self.path.display(),
                self.frame_length
            )));
        }
        Ok(Some(u64::from_le_bytes(index)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temporary_path(name: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "rngtk-automation-test-{}-{name}",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);
        path
    }

    #[test]
    fn frames_read_back_as_they_were_written() {
        let path = temporary_path("frames");
        let writer = Writer::create(&path).unwrap();
        let first: Vec<u32> = (0..64).collect();
        let second = vec![0xff12_3456; 64];
        writer
            .push(Frame {
                index: 0,
                pixels: first.clone(),
            })
            .unwrap();
        writer
            .push(Frame {
                index: 7,
                pixels: second.clone(),
            })
            .unwrap();
        writer.finish().unwrap();

        let mut reader = Reader::open(&path, 64 * 4).unwrap();
        let mut bytes = Vec::new();
        assert_eq!(reader.next_into(&mut bytes).unwrap(), Some(0));
        assert_eq!(
            bytes,
            first
                .iter()
                .flat_map(|word| word.to_le_bytes())
                .collect::<Vec<_>>()
        );
        assert_eq!(reader.next_into(&mut bytes).unwrap(), Some(7));
        assert_eq!(&bytes[..4], [0x56, 0x34, 0x12, 0xff]);
        assert_eq!(reader.next_into(&mut bytes).unwrap(), None);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn a_file_cut_inside_a_frame_fails() {
        let path = temporary_path("cut");
        let writer = Writer::create(&path).unwrap();
        writer
            .push(Frame {
                index: 0,
                pixels: vec![1; 16],
            })
            .unwrap();
        writer.finish().unwrap();
        let length = std::fs::metadata(&path).unwrap().len();
        File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_len(length - 1)
            .unwrap();

        let mut reader = Reader::open(&path, 16 * 4).unwrap();
        assert!(reader.next_into(&mut Vec::new()).is_err());
        std::fs::remove_file(path).unwrap();
    }
}
