//! Encodes a recording's frames (intermediate.rs) into its video, with
//! `GStreamer`: AV1 in MP4, or VP9 in `WebM`, at 60 frames a second, a frame for
//! each of the output's refreshes, as video editors take best.
//!
//! The video has no alpha: its pixels are the frames' premultiplied ones,
//! read as `BGRx`, which is what they show over black. Its size is the
//! frames', made even and at least 64 pixels, as the encoders need, the
//! rest black.

use std::path::Path;

use gstreamer as gst;
use gstreamer::prelude::*;
use gstreamer_app as gst_app;

use super::intermediate::Reader;

/// How many frames a second a video has: one for each of the output's
/// refreshes.
pub const FRAMES_PER_SECOND: u64 = 60;
/// How many frames wait for the encoder.
const QUEUED_FRAMES: usize = 4;
/// The smallest width or height the encoders take.
const MINIMUM_SIZE: usize = 64;

/// What a video is encoded as, which its file's extension says.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Format {
    /// AV1 in MP4.
    Mp4,
    /// VP9 in `WebM`.
    WebM,
}

impl Format {
    /// The format of a video at `path`.
    ///
    /// # Errors
    ///
    /// If its extension is neither `.mp4` nor `.webm`.
    pub fn of(path: &Path) -> Result<Self, String> {
        match path.extension().and_then(|extension| extension.to_str()) {
            Some("mp4") => Ok(Self::Mp4),
            Some("webm") => Ok(Self::WebM),
            _ => Err(format!(
                "a recording is saved as .mp4 or .webm, not as {}",
                path.display()
            )),
        }
    }
}

/// A recording's frames: where they are, and their size in pixels.
pub struct Frames<'a> {
    pub path: &'a Path,
    pub width: usize,
    pub height: usize,
}

/// Encodes `frames` into a video `length` frames long at `file`, each frame
/// of the video the last of `frames` that starts at or before it.
///
/// # Errors
///
/// If `GStreamer` lacks the format's elements, or the frames can't be read, or
/// the video written.
pub fn encode(frames: &Frames, length: u64, file: &Path, format: Format) -> Result<(), String> {
    gst::init().map_err(|error| format!("GStreamer could not start: {error}"))?;
    let width = video_dimension(frames.width);
    let height = video_dimension(frames.height);
    let (pipeline, source) = pipeline(width, height, file, format)?;
    pipeline
        .set_state(gst::State::Playing)
        .map_err(|_| pipeline_failure(&pipeline))?;
    let pushed = push_frames(&source, frames, (width, height), length);
    // Ends the video whether or not every frame was pushed, so GStreamer says
    // why it failed.
    let _ = source.end_of_stream();
    let bus = pipeline.bus().expect("a pipeline has a bus");
    let ended = bus.timed_pop_filtered(
        gst::ClockTime::NONE,
        &[gst::MessageType::Eos, gst::MessageType::Error],
    );
    let failure = match ended.as_ref().map(|message| message.view()) {
        Some(gst::MessageView::Error(error)) => Some(error_text(error)),
        _ => None,
    };
    let _ = pipeline.set_state(gst::State::Null);
    match failure {
        Some(failure) => Err(failure),
        None => pushed,
    }
}

/// A video's width or height for frames' `dimension`.
fn video_dimension(dimension: usize) -> usize {
    dimension.next_multiple_of(2).max(MINIMUM_SIZE)
}

/// The pipeline that encodes `BGRx` frames of `width` by `height` pixels into
/// `file`, and the source the frames go to.
fn pipeline(
    width: usize,
    height: usize,
    file: &Path,
    format: Format,
) -> Result<(gst::Pipeline, gst_app::AppSrc), String> {
    let caps = gst::Caps::builder("video/x-raw")
        .field("format", "BGRx")
        .field(
            "width",
            i32::try_from(width).map_err(|_| "the video is too wide")?,
        )
        .field(
            "height",
            i32::try_from(height).map_err(|_| "the video is too tall")?,
        )
        .field(
            "framerate",
            gst::Fraction::new(i32::try_from(FRAMES_PER_SECOND).expect("a small number"), 1),
        )
        .build();
    let source = gst_app::AppSrc::builder()
        .caps(&caps)
        .format(gst::Format::Time)
        // Waits for the encoder rather than queue every frame in memory.
        .block(true)
        .max_bytes(u64::try_from(width * height * 4 * QUEUED_FRAMES).unwrap_or(u64::MAX))
        .build();
    let mut elements = vec![
        source.clone().upcast::<gst::Element>(),
        element("videoconvert")?,
    ];
    match format {
        Format::Mp4 => {
            let encoder = element("svtav1enc")?;
            // Quality an app's text stays sharp at, at the speed a recording
            // encodes at about as fast as it plays.
            encoder.set_property("preset", 8_u32);
            encoder.set_property("crf", 24_i32);
            elements.extend([encoder, element("av1parse")?, element("mp4mux")?]);
        }
        Format::WebM => {
            let encoder = element("vp9enc")?;
            encoder.set_property_from_str("end-usage", "cq");
            encoder.set_property("cq-level", 20_i32);
            // In constant quality, only a ceiling, which it never reaches.
            encoder.set_property("target-bitrate", 100_000_000_i32);
            encoder.set_property("cpu-used", 4_i32);
            encoder.set_property("row-mt", true);
            let threads = std::thread::available_parallelism().map_or(1, usize::from);
            encoder.set_property("threads", i32::try_from(threads).unwrap_or(1));
            elements.extend([encoder, element("webmmux")?]);
        }
    }
    let sink = element("filesink")?;
    sink.set_property("location", file);
    elements.push(sink);

    let pipeline = gst::Pipeline::new();
    pipeline
        .add_many(&elements)
        .and_then(|()| gst::Element::link_many(&elements))
        .map_err(|error| format!("the video's pipeline could not be made: {error}"))?;
    Ok((pipeline, source))
}

/// A `GStreamer` element of `factory`.
fn element(factory: &str) -> Result<gst::Element, String> {
    gst::ElementFactory::make(factory)
        .build()
        .map_err(|_| format!("GStreamer has no {factory}, which recordings need"))
}

/// Pushes a frame for each of the video's `length`: each the last of `frames`
/// that starts at or before it, in a `size` frame.
fn push_frames(
    source: &gst_app::AppSrc,
    frames: &Frames,
    size: (usize, usize),
    length: u64,
) -> Result<(), String> {
    let read_failed = |error: std::io::Error| format!("the recording could not be read: {error}");
    let mut reader =
        Reader::open(frames.path, frames.width * frames.height * 4).map_err(read_failed)?;
    let mut pixels = Vec::new();
    let mut upcoming = reader.next_into(&mut pixels).map_err(read_failed)?;
    let mut current: Option<gst::Buffer> = None;
    for index in 0..length {
        while let Some(start) = upcoming
            && start <= index
        {
            current = Some(video_frame(&pixels, frames, size));
            upcoming = reader.next_into(&mut pixels).map_err(read_failed)?;
        }
        let Some(frame) = &current else {
            return Err("the recording has no first frame".to_owned());
        };
        // The same memory, at the next time.
        let mut buffer = frame.copy();
        let buffer_mut = buffer.get_mut().expect("a new buffer is writable");
        buffer_mut.set_pts(frame_time(index));
        buffer_mut.set_duration(frame_time(index + 1) - frame_time(index));
        // A failed push means the pipeline failed, which its bus says.
        if source.push_buffer(buffer).is_err() {
            return Ok(());
        }
    }
    Ok(())
}

/// When the video's frame `index` starts.
fn frame_time(index: u64) -> gst::ClockTime {
    gst::ClockTime::from_nseconds(index * 1_000_000_000 / FRAMES_PER_SECOND)
}

/// A video frame of `size` from a frame's `BGRA` `pixels`, at its top left
/// corner, black around it.
fn video_frame(pixels: &[u8], frames: &Frames, (width, height): (usize, usize)) -> gst::Buffer {
    let row = frames.width * 4;
    let mut frame = vec![0_u8; width * height * 4];
    for (source, destination) in pixels
        .chunks_exact(row)
        .zip(frame.chunks_exact_mut(width * 4))
    {
        destination[..row].copy_from_slice(source);
    }
    gst::Buffer::from_mut_slice(frame)
}

/// Why the pipeline failed, from its bus, which says it.
fn pipeline_failure(pipeline: &gst::Pipeline) -> String {
    pipeline
        .bus()
        .and_then(|bus| bus.pop_filtered(&[gst::MessageType::Error]))
        .and_then(|message| match message.view() {
            gst::MessageView::Error(error) => Some(error_text(error)),
            _ => None,
        })
        .unwrap_or_else(|| "the video could not be encoded".to_owned())
}

fn error_text(error: &gst::message::Error) -> String {
    format!("the video could not be encoded: {}", error.error())
}

#[cfg(test)]
mod tests {
    use super::super::intermediate::{Frame, Writer};
    use super::*;

    const RED: u32 = 0xffff_0000;
    const BLUE: u32 = 0xff00_00ff;

    /// A decoded video: its size, and each frame's `BGRx` bytes.
    struct Decoded {
        width: usize,
        height: usize,
        frames: Vec<Vec<u8>>,
    }

    impl Decoded {
        /// The red, green and blue of the pixel at `x`, `y` of frame `index`.
        fn color(&self, index: usize, x: usize, y: usize) -> [u8; 3] {
            let offset = (y * self.width + x) * 4;
            let pixel = &self.frames[index][offset..offset + 3];
            [pixel[2], pixel[1], pixel[0]]
        }
    }

    fn decode(file: &Path) -> Decoded {
        let pipeline = gst::parse::launch(&format!(
            "filesrc location={} ! decodebin ! videoconvert ! video/x-raw,format=BGRx \
             ! appsink name=frames sync=false",
            file.display()
        ))
        .unwrap()
        .downcast::<gst::Pipeline>()
        .unwrap();
        let sink = pipeline
            .by_name("frames")
            .unwrap()
            .downcast::<gst_app::AppSink>()
            .unwrap();
        pipeline.set_state(gst::State::Playing).unwrap();
        let mut decoded = Decoded {
            width: 0,
            height: 0,
            frames: Vec::new(),
        };
        while let Ok(sample) = sink.pull_sample() {
            let structure = sample.caps().unwrap().structure(0).unwrap().to_owned();
            decoded.width = usize::try_from(structure.get::<i32>("width").unwrap()).unwrap();
            decoded.height = usize::try_from(structure.get::<i32>("height").unwrap()).unwrap();
            let buffer = sample.buffer().unwrap().map_readable().unwrap();
            decoded.frames.push(buffer.to_vec());
        }
        pipeline.set_state(gst::State::Null).unwrap();
        decoded
    }

    /// Encodes red frames of 65 by 33 pixels, then blue ones from the
    /// video's frame 30, into a video 60 frames long, and decodes it.
    fn encode_and_decode(format: Format, extension: &str) -> Decoded {
        let base = std::env::temp_dir().join(format!(
            "rngtk-automation-test-{}-encoded-{extension}",
            std::process::id()
        ));
        let frames_path = base.with_extension("frames");
        let file = base.with_extension(extension);
        let writer = Writer::create(&frames_path).unwrap();
        for (index, pixel) in [(0, RED), (30, BLUE)] {
            writer
                .push(Frame {
                    index,
                    pixels: vec![pixel; 65 * 33],
                })
                .unwrap();
        }
        writer.finish().unwrap();
        let frames = Frames {
            path: &frames_path,
            width: 65,
            height: 33,
        };
        encode(&frames, 60, &file, format).unwrap();
        let decoded = decode(&file);
        std::fs::remove_file(frames_path).unwrap();
        std::fs::remove_file(file).unwrap();
        decoded
    }

    /// Whether a decoded color is near `expected`, as lossy video keeps it.
    fn near(color: [u8; 3], expected: [u8; 3]) -> bool {
        color
            .iter()
            .zip(expected)
            .all(|(channel, expected)| channel.abs_diff(expected) < 24)
    }

    fn check(decoded: &Decoded) {
        assert_eq!((decoded.width, decoded.height), (66, 64));
        assert_eq!(decoded.frames.len(), 60);
        assert!(near(decoded.color(29, 30, 16), [255, 0, 0]));
        assert!(near(decoded.color(30, 30, 16), [0, 0, 255]));
        assert!(near(decoded.color(59, 30, 16), [0, 0, 255]));
        // Black around the frames.
        assert!(near(decoded.color(59, 30, 60), [0, 0, 0]));
    }

    #[test]
    fn frames_encode_into_an_mp4_file_at_60_a_second() {
        check(&encode_and_decode(Format::Mp4, "mp4"));
    }

    #[test]
    fn frames_encode_into_a_webm_file_at_60_a_second() {
        check(&encode_and_decode(Format::WebM, "webm"));
    }

    #[test]
    fn a_video_s_format_is_its_extension_s() {
        assert_eq!(Format::of(Path::new("demo.mp4")), Ok(Format::Mp4));
        assert_eq!(Format::of(Path::new("/videos/demo.webm")), Ok(Format::WebM));
        assert!(Format::of(Path::new("demo.gif")).is_err());
        assert!(Format::of(Path::new("demo")).is_err());
    }

    #[test]
    fn a_video_is_even_and_large_enough() {
        assert_eq!(video_dimension(801), 802);
        assert_eq!(video_dimension(800), 800);
        assert_eq!(video_dimension(20), 64);
    }

    #[test]
    fn frames_start_at_the_output_s_refreshes() {
        assert_eq!(frame_time(0), gst::ClockTime::ZERO);
        assert_eq!(frame_time(60), gst::ClockTime::SECOND);
        assert_eq!(frame_time(1).nseconds(), 16_666_666);
    }
}
