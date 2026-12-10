//! A recording on the compositor, with a raw Wayland client (compositor/tests.rs).

use std::path::PathBuf;
use std::time::Duration;

use super::Recording;
use super::intermediate::Reader;
use crate::compositor::WindowMode;
use crate::compositor::tests::Harness;
use crate::protocol::{CaptureArea, Idle};

const RED: u32 = 0xffff_0000;
const BLUE: u32 = 0xff00_00ff;

fn video_path(name: &str) -> PathBuf {
    std::env::temp_dir().join(format!(
        "rngtk-automation-test-{}-{name}.mp4",
        std::process::id()
    ))
}

/// The recording's frames so far: each one's index and pixels.
fn frames(recording: &mut Recording) -> Vec<(u64, Vec<u8>)> {
    recording.end_writing().unwrap();
    let (width, height) = recording.pixel_size;
    let mut reader = Reader::open(&recording.frames_path, width * height * 4).unwrap();
    let mut frames = Vec::new();
    let mut pixels = Vec::new();
    while let Some(index) = reader.next_into(&mut pixels).unwrap() {
        frames.push((index, pixels.clone()));
    }
    frames
}

/// `pixel`, `count` times, as a frame's bytes.
fn filled(pixel: u32, count: usize) -> Vec<u8> {
    (0..count).flat_map(|_| pixel.to_le_bytes()).collect()
}

#[test]
fn it_takes_a_frame_at_each_refresh_after_a_change_and_none_otherwise() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 2, 2, RED);
    let file = video_path("changes");
    let mut recording = Recording::start(
        &harness.compositor,
        1,
        CaptureArea::Window,
        None,
        Idle::Keep,
        &file,
    )
    .unwrap();

    std::thread::sleep(Duration::from_millis(2));
    recording.on_refresh(&harness.compositor);
    let buffer = harness.buffer(2, 2, BLUE);
    surface.attach(Some(&buffer), 0, 0);
    surface.commit();
    harness.pump();
    recording.on_refresh(&harness.compositor);
    recording.on_refresh(&harness.compositor);

    let frames = frames(&mut recording);
    assert_eq!(frames.len(), 2);
    assert_eq!(frames[0], (0, filled(RED, 4)));
    assert_eq!(frames[1].1, filled(BLUE, 4));
    drop(recording);
    assert!(!frames_left(&file));
}

#[test]
fn its_frames_keep_the_size_the_window_had() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 2, 2, RED);
    let file = video_path("size");
    let mut recording = Recording::start(
        &harness.compositor,
        1,
        CaptureArea::Window,
        None,
        Idle::Keep,
        &file,
    )
    .unwrap();

    let buffer = harness.buffer(1, 3, BLUE);
    surface.attach(Some(&buffer), 0, 0);
    surface.commit();
    harness.pump();
    recording.on_refresh(&harness.compositor);

    // Cut below, transparent on the right.
    let frames = frames(&mut recording);
    let row = [filled(BLUE, 1), filled(0, 1)].concat();
    assert_eq!(frames[1].1, [row.clone(), row].concat());
}

#[test]
fn a_recording_is_saved_as_a_video() {
    let harness = Harness::new(800, 600, WindowMode::Windowed);
    let result = Recording::start(
        &harness.compositor,
        1,
        CaptureArea::Screen,
        None,
        Idle::Trim,
        &video_path("format").with_extension("gif"),
    );
    assert!(result.is_err());
}

/// Whether a recording left its frames beside its video.
fn frames_left(file: &std::path::Path) -> bool {
    super::frames_path(file).exists()
}
