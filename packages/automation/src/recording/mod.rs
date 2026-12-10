//! Recordings: videos of what the app shows, for people, such as for a video
//! that presents it. A recording shows what the app presented, at the time
//! it did, and nothing the automation tool draws: no pointer, no finger.
//!
//! At each of the output's refreshes that follows a change, the recording
//! takes a frame of its area, as a screenshot takes it (`capture_sized`), at
//! the size the area had when it started, and writes it, compressed, to a
//! file beside its video (intermediate.rs). Once it ends, a thread of its own
//! encodes the frames into the video (encoder.rs), so encoding never takes
//! the machine from the app while it runs. Its timeline (timeline.rs) leaves
//! out the time the app waits for input, but for a short hold.

mod encoder;
mod intermediate;
mod timeline;

use std::path::{Path, PathBuf};
use std::time::Duration;

use futures_channel::oneshot;
use smithay::utils::{Logical, Size};

use crate::compositor::{self, Area, CaptureError, Compositor};
use crate::protocol::{CaptureArea, ErrorCode, Failure, Idle, Recorded, WindowId};

use self::encoder::{Format, Frames};
use self::intermediate::{Frame, Writer};
use self::timeline::Timeline;

/// How long the video holds the app once it has settled, before it leaves
/// out the rest of the wait for the next input: 0.6 seconds, in refreshes.
const HOLD_REFRESHES: u64 = 36;

/// A recording of a launch's window or screen.
pub struct Recording {
    /// The launch it records, which it records until it ends.
    pub launch: u32,
    /// The window it records, or `None` for the screen.
    window: Option<WindowId>,
    /// Its frames' size, the area's when it started.
    size: Size<i32, Logical>,
    /// Its frames' size, in pixels.
    pixel_size: (usize, usize),
    timeline: Timeline,
    /// Writes its frames, until it ends or fails.
    writer: Option<Writer>,
    /// Where its frames go, until it is encoded.
    frames_path: PathBuf,
    /// Its video.
    file: PathBuf,
    format: Format,
    /// When it last looked for a change, on the compositor's clock.
    looked_at: Duration,
    /// Whether it left out a frame since the last input.
    left_out: bool,
    /// The refresh its launch ended at, once it has.
    ended_at: Option<u64>,
    /// Why it failed, once it has.
    failure: Option<Failure>,
}

impl Recording {
    /// Starts recording what `area` shows, as `compositor` shows it now, into
    /// `file`, leaving out the time the app waits for input unless `idle`
    /// keeps it.
    ///
    /// # Errors
    ///
    /// If `file` is no video, the window doesn't show, or its frames can't
    /// be written.
    pub fn start(
        compositor: &Compositor,
        launch: u32,
        area: CaptureArea,
        window: Option<WindowId>,
        idle: Idle,
        file: &Path,
    ) -> Result<Self, Failure> {
        let format = Format::of(file).map_err(|why| (ErrorCode::InvalidRequest, why))?;
        let window = match area {
            CaptureArea::Window => {
                let window = compositor
                    .window_or_main(window)
                    .map_err(|message| (ErrorCode::NoWindow, message))?;
                let id = compositor::window_id(window).ok_or_else(|| {
                    (
                        ErrorCode::Internal,
                        "a window that shows has no id".to_owned(),
                    )
                })?;
                Some(id)
            }
            CaptureArea::Screen if window.is_some() => {
                return Err((
                    ErrorCode::InvalidRequest,
                    "a recording of the screen shows every window: `window` is for `area: window`"
                        .to_owned(),
                ));
            }
            CaptureArea::Screen => None,
        };
        let image = capture(compositor, window, None, Vec::new())?;
        let frames_path = frames_path(file);
        let writer = Writer::create(&frames_path).map_err(|error| {
            (
                ErrorCode::Io,
                format!("{} could not be written: {error}", frames_path.display()),
            )
        })?;
        let scale = compositor.output.current_scale().integer_scale();
        let size = Size::from((
            i32::try_from(image.width).unwrap_or(i32::MAX) / scale,
            i32::try_from(image.height).unwrap_or(i32::MAX) / scale,
        ));
        let now = compositor.now();
        let refresh = compositor.frame_clock.refresh_at(now);
        let hold = match idle {
            Idle::Trim => Some(HOLD_REFRESHES),
            Idle::Keep => None,
        };
        let mut recording = Self {
            launch,
            window,
            size,
            pixel_size: (image.width, image.height),
            timeline: Timeline::new(refresh, hold),
            writer: Some(writer),
            frames_path,
            file: file.to_owned(),
            format,
            looked_at: now,
            left_out: false,
            ended_at: None,
            failure: None,
        };
        recording.write(0, image.pixels);
        Ok(recording)
    }

    /// Takes the frame the output shows at this refresh, if what it shows
    /// changed since the last.
    pub fn on_refresh(&mut self, compositor: &Compositor) {
        let now = compositor.now();
        let changed = compositor.last_change > self.looked_at;
        self.looked_at = now;
        if !changed {
            return;
        }
        match self.timeline.frame(compositor.frame_clock.refresh_at(now)) {
            Some(index) => self.take_frame(compositor, index),
            None => self.left_out = true,
        }
    }

    /// Input starts: the video goes on, from what the output shows now if it
    /// left frames out.
    pub fn on_input(&mut self, compositor: &Compositor) {
        let refresh = compositor.frame_clock.refresh_at(compositor.now());
        self.timeline.input(refresh);
        if std::mem::take(&mut self.left_out)
            && let Some(index) = self.timeline.frame(refresh)
        {
            self.take_frame(compositor, index);
        }
    }

    /// The app has settled.
    pub fn on_settled(&mut self, compositor: &Compositor) {
        let refresh = compositor.frame_clock.refresh_at(compositor.now());
        self.timeline.settled(refresh);
    }

    /// Its launch ends: the video ends now.
    pub fn on_launch_end(&mut self, compositor: &Compositor) {
        let refresh = compositor.frame_clock.refresh_at(compositor.now());
        self.ended_at.get_or_insert(refresh + 1);
    }

    /// Ends the recording, now unless its launch has ended, and encodes its
    /// video on a thread of its own, which answers once it has.
    pub fn finish(
        mut self,
        compositor: Option<&Compositor>,
    ) -> oneshot::Receiver<Result<Recorded, Failure>> {
        let (answer, answered) = oneshot::channel();
        let end = self.ended_at.or_else(|| {
            compositor.map(|compositor| compositor.frame_clock.refresh_at(compositor.now()) + 1)
        });
        let length = self.timeline.length(end.unwrap_or_default());
        if let Err(failure) = self.end_writing() {
            let _ = answer.send(Err(failure));
            return answered;
        }
        // The encoding's now, which removes them once it is done.
        let frames_path = std::mem::take(&mut self.frames_path);
        let (width, height) = self.pixel_size;
        let (file, format) = (self.file.clone(), self.format);
        let encode = {
            let frames_path = frames_path.clone();
            move || {
                let frames = Frames {
                    path: &frames_path,
                    width,
                    height,
                };
                let encoded = encoder::encode(&frames, length, &file, format);
                let _ = std::fs::remove_file(&frames_path);
                let _ = answer.send(match encoded {
                    Ok(()) => Ok(Recorded {
                        file: file.display().to_string(),
                        frames: length,
                        duration_ms: length * 1000 / encoder::FRAMES_PER_SECOND,
                    }),
                    Err(why) => Err((ErrorCode::Io, why)),
                });
            }
        };
        // If it can't start, its answer goes with it, which says so.
        if std::thread::Builder::new()
            .name("encoding".to_owned())
            .spawn(encode)
            .is_err()
        {
            let _ = std::fs::remove_file(&frames_path);
        }
        answered
    }

    /// Writes the frames left, and closes their file.
    fn end_writing(&mut self) -> Result<(), Failure> {
        if let Some(failure) = self.failure.take() {
            return Err(failure);
        }
        let writer = self
            .writer
            .take()
            .ok_or_else(|| (ErrorCode::Internal, "the recording has stopped".to_owned()))?;
        writer.finish().map_err(|error| self.write_failure(&error))
    }

    /// Why the frames could not be written.
    fn write_failure(&self, error: &std::io::Error) -> Failure {
        (
            ErrorCode::Io,
            format!(
                "{} could not be written: {error}",
                self.frames_path.display()
            ),
        )
    }

    /// Takes the frame `index` of the video, unless the recording failed.
    fn take_frame(&mut self, compositor: &Compositor, index: u64) {
        let Some(writer) = &self.writer else {
            return;
        };
        let spare = writer.spare_pixels();
        match capture(compositor, self.window, Some(self.size), spare) {
            Ok(image) => self.write(index, image.pixels),
            // The window has gone, as the app closes it: the video keeps
            // showing it as it last was.
            Err((ErrorCode::NoWindow, _)) => {}
            Err(failure) => self.fail(failure),
        }
    }

    /// Writes the frame `index`.
    fn write(&mut self, index: u64, pixels: Vec<u32>) {
        let Some(writer) = &self.writer else {
            return;
        };
        if writer.push(Frame { index, pixels }).is_err() {
            // Its thread has ended, as it failed, which `finish` says.
            if let Err(error) = self.writer.take().map_or(Ok(()), Writer::finish) {
                self.fail(self.write_failure(&error));
            }
        }
    }

    /// Stops taking frames, as the recording failed.
    fn fail(&mut self, failure: Failure) {
        self.writer = None;
        self.failure.get_or_insert(failure);
    }
}

impl Drop for Recording {
    /// A recording that isn't encoded leaves no frames behind.
    fn drop(&mut self) {
        drop(self.writer.take());
        if !self.frames_path.as_os_str().is_empty() {
            let _ = std::fs::remove_file(&self.frames_path);
        }
    }
}

/// A frame of `window`, or of the screen, at `size`, if given, on `pixels`'
/// memory.
fn capture(
    compositor: &Compositor,
    window: Option<WindowId>,
    size: Option<Size<i32, Logical>>,
    pixels: Vec<u32>,
) -> Result<compositor::Image, Failure> {
    let area = match window {
        Some(id) => Area::Window(
            compositor
                .window(id)
                .ok_or_else(|| (ErrorCode::NoWindow, "the window has gone".to_owned()))?,
        ),
        None => Area::Screen,
    };
    let image = match size {
        Some(size) => compositor::capture_sized(compositor, area, size, pixels),
        None => compositor::capture(compositor, area),
    };
    image.map_err(|error| match error {
        CaptureError::NoWindow => (ErrorCode::NoWindow, "the window has gone".to_owned()),
        CaptureError::Unsupported(why) => (ErrorCode::UnsupportedSurface, why),
    })
}

/// Where a video's frames go until it is encoded: beside it, hidden.
fn frames_path(file: &Path) -> PathBuf {
    let name = file
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    file.with_file_name(format!(".{name}.frames"))
}

#[cfg(test)]
mod tests;
