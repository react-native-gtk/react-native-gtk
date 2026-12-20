//! The automation tool's protocol, which everything that drives it speaks: JSON, a
//! request on each line and a reply on each line, as `serve --stdio` reads
//! and writes them.
//!
//! A request names a method, with its parameters:
//! `{"id": 1, "method": "shutdown", "params": {}}`. Its reply carries its id,
//! and its result or why it failed: `{"id": 1, "result": {}}`, or
//! `{"id": 1, "error": {"code": "invalid-request", "message": "..."}}`. A
//! request the automation tool can't read gets a reply with a null id.
//!
//! A client starts with `hello`, which says the protocol's version.
//!
//! `cargo test` writes these types in TypeScript, in `protocol.ts`, for the
//! tests' harness, and fails if that file is out of date.

use std::collections::BTreeMap;
use std::rc::Rc;

use serde::{Deserialize, Serialize};

pub use crate::accessibility::tree::AccessibilityTree;

/// The protocol's version, which `hello` says, and which changes whenever
/// a client written for the previous one would no longer work.
pub const PROTOCOL_VERSION: u32 = 1;

/// What tells a request's reply from the others'.
pub type RequestId = u32;

/// A request: its id, and the method it calls.
#[derive(Debug, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Request {
    pub id: RequestId,
    #[serde(flatten)]
    pub call: Call,
}

/// The reply to a request, with the request's id, or none for a request the
/// automation tool couldn't read.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Reply {
    pub id: Option<RequestId>,
    #[serde(flatten)]
    pub outcome: Outcome,
}

/// A method's result, or why it failed.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Outcome {
    /// The method's result, whose type `Methods` gives.
    Result(#[cfg_attr(test, ts(type = "unknown"))] serde_json::Value),
    Error(Error),
}

/// Why a request failed: what kind of failure, for the program that sent it,
/// and what happened, for the person reading it.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Error {
    pub code: ErrorCode,
    pub message: String,
}

/// Why a request failed: what kind of failure, and what happened.
pub type Failure = (ErrorCode, String);

/// What kind of failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ErrorCode {
    /// The request isn't JSON, or names no method the automation tool has, or its
    /// parameters aren't the method's.
    InvalidRequest,
    /// An app runs already: the automation tool runs one at a time.
    Busy,
    /// No app runs.
    NotRunning,
    /// The app didn't start, or exited before its window showed.
    AppExited,
    /// What the request waits for didn't happen in time.
    Timeout,
    /// The app has no window showing, or none with the id asked for.
    NoWindow,
    /// An action can't be done, such as typing a character the keyboard's
    /// layout has no key for.
    InvalidAction,
    /// A surface of the app shows in a way screenshots don't composite, such
    /// as scaled or turned.
    UnsupportedSurface,
    /// The desktop lacks what apps need, such as their fonts or Mesa's
    /// software Vulkan driver, or can't be made.
    Desktop,
    /// The app's accessibility tree can't be read: it was launched without
    /// `accessibility`, its accessibility bus didn't start or has gone, or
    /// the app isn't on it.
    Accessibility,
    /// The desktop's portal can't answer: the app was launched without
    /// `portal`, or the portal has gone.
    Portal,
    /// The app's marks can't be read: the last launch was without `profile`.
    Profiler,
    /// The request needs the automation tool's own compositor, and the app
    /// runs on Mutter.
    Mutter,
    /// A recording runs already, or none runs.
    Recording,
    /// A file couldn't be read or written, or a process started.
    Io,
    /// The automation tool failed in a way it shouldn't, which is the automation tool's bug.
    Internal,
}

impl Error {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

/// The parameters or the result of a method that has none.
#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Empty {}

/// `launch`'s parameters: the app's command, its environment, where it
/// runs, the compositor it runs on, how its windows show, the output's
/// size, the desktop's settings, the person's languages, as `LANGUAGE` lists them, `de:fr`, whether its
/// accessibility tree is to be read, and how long its window may take to
/// show, 20 seconds unless given.
///
/// The app runs with the desktop's environment (desktop.rs): a home of its
/// own, `GSettings`' defaults alone, GNOME's fonts and emoji alone, GTK's
/// Vulkan renderer on Mesa's software driver; then `env`, which may change
/// it, as `PATH` is the caller's to give, and the variables of the automation tool's
/// own environment `inherit` names, as a session in an app's sandbox gives it
/// the sandbox's `PATH`; then the compositor's `WAYLAND_DISPLAY` and
/// `XDG_RUNTIME_DIR`.
///
/// With `accessibility`, the app runs on an accessibility bus of its own,
/// with AT-SPI's registry, as on a desktop with a screen reader:
/// `GTK_A11Y` and `AT_SPI_BUS_ADDRESS` are added to its environment.
///
/// Unless `portal` is false, the desktop's portal runs on the app's session
/// bus, as `org.freedesktop.portal.Desktop`, with the portals the automation tool has:
/// Notification, whose notifications the `notification` action presses,
/// `FileChooser`, whose dialog the `chooseFiles` and `cancelFileChooser`
/// actions answer, both of which `desktop` reads, and Settings, which
/// answers GNOME's settings, from its installed schemas, with `settings`
/// over them, as GTK and libadwaita read them on GNOME, and which the
/// `changeSettings` action changes. Without the portal, the app has GTK's
/// and libadwaita's own defaults, and `settings` is refused. It knows the app
/// by the name the app's connection owns on the bus, as a `GApplication`
/// owns its ID: an app that owns none can't send notifications. GTK uses the
/// portals it has, as on a desktop, for what it would use them for in a
/// sandbox: its file dialogs, for one.
///
/// With `windowShadows` false, GTK draws no shadow around the app's windows,
/// which a user stylesheet of the app's configuration says: a window's
/// screenshot then has its corners and edge alone, without the part of the
/// shadow that falls inside its rectangle.
///
/// With `dbusActivate`, an application ID, the app starts as the desktop
/// starts an app with `DBusActivatable`: `argv` is its command as its D-Bus
/// service runs it, with `--gapplication-service`, and once the app owns
/// its ID on its session bus, the desktop calls its
/// `org.freedesktop.Application`'s `Activate`, which opens its window. The
/// desktop's portal does that, so it needs `portal`. With `open` too, it
/// calls `Open` instead, as when a person opens files or URLs with the app:
/// URIs, or paths, absolute or in the app's home (`~/notes.txt`), which it
/// passes as `file://` URIs.
///
/// With `profile`, the automation tool collects the marks GTK and `GLib` make
/// in the app, as sysprof does: `SYSPROF_CONTROL_FD` is added to its
/// environment, and `marks` reads them. `GLib` then marks each source it
/// dispatches, which costs the app a little time.
///
/// With `compositor` `mutter`, the app runs on GNOME's own compositor rather
/// than the automation tool's, as a benchmark of the app on a GNOME desktop
/// needs: the machine's Mutter, headless, with a monitor of the output's size
/// at 60 Hz, on the app's session bus. The app
/// draws on the machine's GPU, with GTK's own choice of renderer, and its
/// windows show as Mutter places them, so `window` is `windowed`, and the
/// output's scale 1. It takes `profile`: it is ready once Mutter has shown
/// its first frame, as its first `Presented window` mark says. `marks`,
/// `logs`, `waitLog`, `waitExit` and `close`, which sends the app `SIGTERM`,
/// answer; what needs the automation tool's own compositor fails with
/// `mutter`. The app's home is the launch's own, so the GPU's shader cache
/// starts empty, unless `env` names one, as `MESA_SHADER_CACHE_DIR`: its
/// first frames then wait for its shaders.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct LaunchParams {
    pub argv: Vec<String>,
    pub env: BTreeMap<String, String>,
    pub cwd: Option<String>,
    pub compositor: Option<CompositorKind>,
    pub window: WindowMode,
    pub output: OutputSize,
    pub settings: Option<Settings>,
    pub languages: Option<String>,
    pub inherit: Option<Vec<String>>,
    pub accessibility: Option<bool>,
    pub portal: Option<bool>,
    pub window_shadows: Option<bool>,
    pub dbus_activate: Option<String>,
    pub open: Option<Vec<String>>,
    pub profile: Option<bool>,
    pub timeout_ms: Option<u32>,
}

/// The desktop's settings, as a person sets them in GNOME's Settings or
/// Tweaks: how much larger text is, 1.25 for Large Text; the interface font,
/// a Pango font name such as "Noto Serif 12"; the color scheme, GNOME's
/// default style for light; the accent color; whether High Contrast is on;
/// whether motion is
/// reduced; and whether scrollbars overlay the content and fade, or stay
/// beside it. GNOME's
/// defaults unless given, but for animations, which are off unless given, as
/// they draw differently each run. The caret never blinks, so that it shows.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct Settings {
    pub text_scale: Option<f64>,
    pub font_name: Option<String>,
    pub color_scheme: Option<ColorScheme>,
    pub accent_color: Option<AccentColor>,
    pub high_contrast: Option<bool>,
    pub animations: Option<bool>,
    pub reduced_motion: Option<bool>,
    pub overlay_scrolling: Option<bool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ColorScheme {
    Light,
    Dark,
}

/// One of GNOME's accent colors, as its Appearance settings offer them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum AccentColor {
    Blue,
    Teal,
    Green,
    Yellow,
    Orange,
    Red,
    Pink,
    Purple,
    Slate,
}

/// The compositor the app runs on: the automation tool's own unless given,
/// or GNOME's, Mutter.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum CompositorKind {
    #[default]
    Automation,
    Mutter,
}

/// How the app's windows show.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum WindowMode {
    /// A window without a parent fills the output, as a kiosk shows it; one
    /// with a parent, such as a dialog's, takes its own size.
    Fullscreen,
    /// Each window takes its own size, with its title bar, as on a desktop.
    Windowed,
}

/// The output's size, in logical pixels, which input, windows and the
/// accessibility tree use, and its scale, 1 unless given, or 2, as a high-density
/// screen's: apps draw at it, and screenshots have `scale` pixels for each
/// logical one.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct OutputSize {
    pub width: u16,
    pub height: u16,
    pub scale: Option<u8>,
}

/// The app `launch` started, and when it started it, in microseconds on the
/// monotonic clock, as GDK's frame clock and `marks` count.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Launched {
    pub pid: u32,
    pub spawned_us: f64,
}

/// A window of the app, as `w1`, `w2`: numbered in the order they first
/// showed, from the launch's start, and never given to another.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[cfg_attr(test, derive(ts_rs::TS), ts(type = "`w${number}`"))]
pub struct WindowId(pub u32);

impl std::fmt::Display for WindowId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "w{}", self.0)
    }
}

impl Serialize for WindowId {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for WindowId {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let text = String::deserialize(deserializer)?;
        text.strip_prefix('w')
            .and_then(|number| number.parse().ok())
            .map(WindowId)
            .ok_or_else(|| {
                serde::de::Error::custom(format!("\"{text}\" is no window: windows are w1, w2..."))
            })
    }
}

/// `settle`'s parameters: how long to wait at most for the app to settle, 2
/// seconds unless given; 0 waits not at all, and says whether it has.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct SettleParams {
    pub timeout_ms: Option<u32>,
}

/// Whether the app settled: it has handled what was done to it, and shows
/// the result, with nothing moving. `exact` says whether the app said so
/// itself, as a development build of a React Native GTK app does, or the
/// compositor only saw nothing change, as for any other app. When it didn't
/// settle in time, `pending` says what it still waited for. `errors` are the
/// errors the app logged since the last reply that said them: JavaScript's,
/// and GTK's and `GLib`'s criticals and warnings, a line each.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Settlement {
    pub settled: bool,
    pub exact: bool,
    pub pending: Vec<Pending>,
    pub errors: Vec<String>,
}

/// What an app that hasn't settled still waits for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Pending {
    /// A window or a popup has yet to take the size or the state the
    /// compositor gave it.
    Configure,
    /// What shows keeps changing: an animation, or a spinner.
    Animation,
    /// JavaScript is still handling what was done to the app.
    Javascript,
    /// A JavaScript timer is due soon, or repeats.
    Timer,
    /// Views React committed are yet to show.
    Mounting,
    /// Images are loading or decoding.
    Images,
    /// Network requests are in flight, which settling never waits for, only
    /// reports.
    Network,
}

/// `screenshot`'s parameters: what it shows, and, for a window's, which
/// window, the app's main window unless given; and how long to wait for the
/// app to settle first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct ScreenshotParams {
    pub area: CaptureArea,
    pub window: Option<WindowId>,
    pub timeout_ms: Option<u32>,
}

/// A screenshot: the PNG file, in base64, its size in pixels, and whether
/// the app had settled when it was taken.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Screenshot {
    pub png: String,
    pub width: u32,
    pub height: u32,
    pub settle: Settlement,
}

/// What a screenshot or a recording shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum CaptureArea {
    /// A window of the app, its title bar included and its shadow left out,
    /// with what of the app shows over it, such as a dialog or a menu, and
    /// transparent where nothing does.
    Window,
    /// The whole screen.
    Screen,
}

/// `record`'s parameters: what it shows, and, for a window's, which window,
/// the app's main window unless given; the video's file, an MP4 (AV1) or a
/// `WebM` (VP9) file, as its extension says, which its frames are kept beside
/// until it ends; whether it keeps the time the app waits for input; and how
/// long to wait for the app to settle first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct RecordParams {
    pub area: CaptureArea,
    pub window: Option<WindowId>,
    pub file: String,
    pub idle: Option<Idle>,
    pub timeout_ms: Option<u32>,
}

/// What a recording makes of the time the app waits for input: from when it
/// settles after a request that acts, until the next request that acts.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Idle {
    /// It holds the app for 0.6 seconds, and leaves the rest out, as the time
    /// whoever drives the app takes to decide what to do next.
    #[default]
    Trim,
    /// It keeps it all, as it happened.
    Keep,
}

/// A recording, encoded: its video's file, and how long it is, in frames, at
/// 60 a second, and in milliseconds.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Recorded {
    pub file: String,
    pub frames: u64,
    pub duration_ms: u64,
}

/// `tree`'s parameters: whether to reply with the tree as data or as the
/// tests' references write it, and how long to wait for the app to settle
/// first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct TreeParams {
    pub format: TreeFormat,
    pub timeout_ms: Option<u32>,
}

/// How `tree` writes the tree.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum TreeFormat {
    /// As data: `AccessibilityTree`, in JSON.
    Json,
    /// As text, a line for each object, as the tests' references write it.
    Text,
}

/// The app's accessibility tree, in the format asked for, `json` or `text`,
/// and whether the app had settled when it was read.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Tree {
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub json: Option<AccessibilityTree>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub text: Option<String>,
    pub settle: Settlement,
}

/// Where a window is on the screen: its window geometry, its title bar
/// included and its shadow left out.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WindowGeometry {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// The app's windows that show, in the order they first showed, and whether
/// the app had settled when they were read.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Windows {
    pub windows: Vec<WindowInfo>,
    pub settle: Settlement,
}

/// A window of the app: its id, its title and app id as it set them, the
/// window it is a dialog of, if any, whether it is the active window, and
/// where it is.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WindowInfo {
    pub id: WindowId,
    pub title: Option<String>,
    pub app_id: Option<String>,
    pub parent: Option<WindowId>,
    pub active: bool,
    pub geometry: WindowGeometry,
}

/// `act`'s parameters: what a person does, in order, and which window its
/// points and `resize` mean, the app's main window unless given. A point is
/// the window's, from the top left corner of its window geometry, as its
/// screenshots show it.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct ActParams {
    pub actions: Vec<Action>,
    pub window: Option<WindowId>,
}

/// A point, in a window's coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

/// Something a person does with the mouse, the keyboard or a finger, or a
/// wait between such things.
///
/// The gestures, `click`, `drag`, `scroll`, `tap` and `swipe`, are made of the
/// others. A drag and a swipe move through the points between their ends, a
/// point at each of the output's refreshes, and each event is stamped with
/// the time it is meant for, from the gesture's start, however late the
/// automation tool sends it.
#[derive(Debug, Clone, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub enum Action {
    /// Moves the pointer to a point, and clicks a button there, `count`
    /// times, 2 for a double click: the left button, once, unless given.
    /// Each click holds the button for 50 ms, as a person's quick click
    /// does, and a double click's clicks are 50 ms apart.
    Click {
        x: i32,
        y: i32,
        button: Option<MouseButton>,
        count: Option<u32>,
    },
    /// Presses a button at `from`, moves the pointer to `to` in `durationMs`,
    /// and releases it there: the left button, in 300 ms, unless given.
    Drag {
        from: Point,
        to: Point,
        duration_ms: Option<u32>,
        button: Option<MouseButton>,
    },
    /// Moves the pointer to a point, and turns the wheel there, a click at
    /// each of the output's refreshes: down for a positive `dy`, right for a
    /// positive `dx`.
    Scroll {
        x: i32,
        y: i32,
        dx: Option<i32>,
        dy: Option<i32>,
    },
    /// Touches a point with a finger not down already, and lifts it 50 ms
    /// later.
    Tap { x: i32, y: i32 },
    /// Puts a finger down at `from`, moves it to `to` in `durationMs`, and
    /// lifts it there: in 300 ms, unless given, with a finger not down
    /// already, unless `finger` says which.
    Swipe {
        from: Point,
        to: Point,
        duration_ms: Option<u32>,
        finger: Option<u32>,
    },
    /// Moves the pointer to a point.
    Move { x: i32, y: i32 },
    /// Presses or releases a mouse button where the pointer is.
    Button { button: MouseButton, pressed: bool },
    /// Turns the wheel, in clicks: down for a positive `dy`, right for a
    /// positive `dx`.
    Wheel { dx: Option<i32>, dy: Option<i32> },
    /// Presses or releases a key, by its keysym's name, as `Return`, `a` or
    /// `Shift_L`.
    Key { key: String, pressed: bool },
    /// Presses each combination of keys and releases it, its modifiers held
    /// from the first: `Control+a`, `Shift+Tab`, `Return`.
    Keys { combinations: Vec<String> },
    /// Types text, with the keys the keyboard's layout types each character
    /// with, Return for a newline.
    Text { text: String },
    /// Puts a finger down at a point.
    TouchDown { finger: u32, x: i32, y: i32 },
    /// Moves a finger that is down to a point.
    TouchMove { finger: u32, x: i32, y: i32 },
    /// Lifts a finger.
    TouchUp { finger: u32 },
    /// Resizes a window, its window geometry, as dragging its edge does,
    /// within its minimum and maximum sizes.
    Resize { width: i32, height: i32 },
    /// Waits, for what takes time on purpose, such as a long press.
    Wait { ms: u32 },
    /// Waits for the keyboard's focus to move to another surface than had it
    /// when the app's window showed or the last `focusMoved` was done, as a
    /// dialog's window opens or closes.
    FocusMoved,
    /// Presses a notification the app shows, as a person presses it in the
    /// desktop's list: the notification itself, or its button labeled
    /// `button`. The desktop withdraws it, and activates its action: an
    /// `app.` action through the app's `org.freedesktop.Application`, any
    /// other with the portal's `ActionInvoked`; one with no default action
    /// activates the app. Done once the app has answered.
    Notification { id: String, button: Option<String> },
    /// Opens files and URLs with the app as it runs, as a person opens them
    /// from another app: its `org.freedesktop.Application`'s `Open`, with
    /// URIs, or paths, absolute or in the app's home (`~/notes.txt`), which
    /// it passes as `file://` URIs. The app needs an application ID. Done
    /// once the app has the call.
    Open { uris: Vec<String> },
    /// Activates the app's action named `action`, as GNOME Shell's "New
    /// Window" activates `new-window`: its `org.freedesktop.Application`'s
    /// `ActivateAction`. The app needs an application ID. Done once the app
    /// has the call.
    Activate { action: String },
    /// Chooses files in the file dialog the app opened last, as a person
    /// does, and presses its button: their absolute paths, or paths in the
    /// app's home, `~/Documents/notes.txt`. A directory, for a dialog that
    /// chooses one, and a single file, unless it takes several. Waits up to
    /// 5 seconds for the app to open one, as a person waits for it to show.
    /// Done once the app has the answer.
    ChooseFiles { paths: Vec<String> },
    /// Cancels the file dialog the app opened last, once it has one open, as
    /// `chooseFiles` does.
    CancelFileChooser,
    /// Changes the desktop's settings, as a person does in GNOME's
    /// Settings: those `settings` gives, the others staying as they are.
    /// The portal says which changed with `SettingChanged`, as GNOME's does.
    /// Done once the app has the changes.
    ChangeSettings { settings: Settings },
    /// Warns the app that memory is low, at `level`, as the system does when
    /// it runs short: low-memory-monitor's warning, which the desktop's
    /// portal passes on to a sandboxed app. Done once the app has it.
    LowMemoryWarning { level: MemoryWarningLevel },
    /// Copies `text` to the clipboard, as a person copies it in another app,
    /// which the app then pastes, until it copies something itself. The
    /// window with the keyboard's focus is offered it at once, as Wayland
    /// offers the clipboard to the focused window.
    Copy { text: String },
}

/// How low memory is, as low-memory-monitor says: `low`, as the system
/// starts to run short, `medium`, as it runs shorter, and `critical`, as it
/// is about to end processes.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum MemoryWarningLevel {
    Low,
    Medium,
    Critical,
}

impl MemoryWarningLevel {
    /// The level's value, as low-memory-monitor sends it.
    pub fn value(self) -> u8 {
        match self {
            Self::Low => 50,
            Self::Medium => 100,
            Self::Critical => 255,
        }
    }
}

/// A mouse button: `back` and `forward` are the side buttons that browse
/// back and forward.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum MouseButton {
    Left,
    Right,
    Middle,
    Back,
    Forward,
}

/// The cursor the app shows under the pointer: a CSS cursor name, `none`
/// for a hidden one, or `custom` for one it draws, or null when the pointer
/// is over none of its surfaces; and whether the app had settled when it was
/// read.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Cursor {
    pub name: Option<String>,
    pub settle: Settlement,
}

/// What the clipboard holds, read as another app pastes it: who copied it,
/// or null when it holds nothing; the types it is offered as; and its text,
/// if it is offered as text; and whether the app had settled when it was
/// read.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Clipboard {
    pub copied_by: Option<ClipboardOwner>,
    pub types: Vec<String>,
    pub text: Option<String>,
    pub settle: Settlement,
}

/// Who copied what the clipboard holds: the app, or the automation tool,
/// with the `copy` action, as another app.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ClipboardOwner {
    App,
    Automation,
}

/// What the app shows on the desktop, through its portal: its
/// notifications, in the order it first showed them, and the file dialog it
/// opened last, which it hasn't closed and no one answered, if any; and
/// whether the app had settled when they were read.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Desktop {
    pub notifications: Vec<NotificationInfo>,
    pub file_chooser: Option<FileChooserInfo>,
    pub settle: Settlement,
}

/// A file dialog, as the app asked the portal for it: whether it opens files
/// or saves one, its title, its button's label, if the app gave one, whether
/// it takes several files, and a directory rather than files, its filters
/// and the one it starts with, by name, the directory it starts in, as
/// `~/Documents` in the app's home, and the name it suggests for the file
/// saved.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FileChooserInfo {
    pub kind: FileChooserKind,
    pub title: String,
    pub accept_label: Option<String>,
    pub multiple: bool,
    pub directory: bool,
    pub filters: Vec<FileFilter>,
    pub current_filter: Option<String>,
    pub current_folder: Option<String>,
    pub current_name: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum FileChooserKind {
    Open,
    Save,
}

/// A file dialog's filter: its name, and the files it shows, each a MIME
/// type, `image/*`, or a glob, `*.md`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FileFilter {
    pub name: String,
    pub patterns: Vec<String>,
}

/// A notification, as the app gave it to the portal: its id, the app's own,
/// its title and body, its priority, what pressing it does, and its
/// buttons.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct NotificationInfo {
    pub id: String,
    pub title: String,
    pub body: Option<String>,
    pub priority: NotificationPriority,
    pub default_action: Option<NotificationAction>,
    pub buttons: Vec<NotificationButton>,
}

/// How urgent a notification is: `normal` unless the app says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum NotificationPriority {
    Low,
    Normal,
    High,
    Urgent,
}

/// An action, by its name, `app.` and the app's action for one of the
/// app's, with its target, if any, in `GVariant`'s text format.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct NotificationAction {
    pub name: String,
    pub target: Option<String>,
}

/// A notification's button: its label, and its action.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct NotificationButton {
    pub label: String,
    pub action: NotificationAction,
}

/// `close`'s parameters: how long the app may take to exit once its windows
/// are closed, 10 seconds unless given, after which it is killed; and whether
/// the session ends instead, as at logout, through the desktop's portal, which
/// GTK quits the app at once the app lets it.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct CloseParams {
    pub timeout_ms: Option<u32>,
    pub logout: Option<bool>,
}

/// How the app exited: its exit code, or the signal that ended it, whether
/// the automation tool killed it, as it was still running when `close`'s time was
/// up, as an app whose dialog keeps its window open is, and the errors it
/// logged since the last reply that said them, as `Settlement` says them.
#[derive(Debug, Clone, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Exited {
    pub code: Option<i32>,
    pub signal: Option<i32>,
    pub killed: bool,
    pub errors: Vec<String>,
}

/// `marks`' parameters: where to start, in marks from the first, as a
/// previous `marks` ended.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct MarksParams {
    pub from: u64,
}

/// The marks the app made, in time order, from `start` to `end`, which count
/// them in the order the automation tool collected them: from where `marks`
/// was asked to start, unless those there have gone, as it keeps the last
/// 100,000 or so. A span, such as a frame, is collected once it ends, after
/// shorter ones that began after it, so a later `marks` may give some that
/// began before the last of the previous one's.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct MarkList {
    pub marks: Vec<Mark>,
    pub start: u64,
    pub end: u64,
}

/// Something a library marked in the app, as sysprof shows it: the process
/// that marked it, the app or one it started; the library, such as `GTK` or
/// `GLib`; its name, such as `Frameclock cycle`, `Presented window` or
/// `Event`; what it says; and when it was, in microseconds on the monotonic
/// clock, for how long.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Mark {
    pub pid: i32,
    pub group: String,
    pub name: String,
    pub message: String,
    pub at_us: f64,
    pub duration_us: f64,
}

/// `logs`' parameters: where in the app's log to start, in bytes from its
/// start, as a previous `logs` ended.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LogsParams {
    pub from: u64,
}

/// `waitLog`'s parameters: the text to wait for, from where in the app's
/// log, in bytes, as `waitLog` or `logs` replied, and how long to wait, 30
/// seconds unless given.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields))]
pub struct WaitLogParams {
    pub text: String,
    pub from: u64,
    pub timeout_ms: Option<u32>,
}

/// Where in the app's log the text `waitLog` waited for ends.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LogFound {
    pub end: u64,
}

/// What the app logged, its standard output and error as they came, from
/// `start`, where `logs` was asked to start unless what was there has gone,
/// as the automation tool keeps the last 16 MiB or so, to `end`.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LogText {
    pub text: String,
    pub start: u64,
    pub end: u64,
}

/// `hello`'s result: the protocol's version, and the automation tool's.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Hello {
    pub protocol: u32,
    pub automation: String,
}

/// Where replies go: the line the server writes for each.
pub type ReplySink = Rc<dyn Fn(&Reply)>;

/// What replies to one request, with a result of type `T`, now or later. If
/// it's dropped without replying, it replies with an internal error, so a
/// request is never left without its reply.
pub struct Responder<T: Serialize> {
    id: RequestId,
    sink: Option<ReplySink>,
    result: std::marker::PhantomData<T>,
}

impl<T: Serialize> Responder<T> {
    pub fn new(id: RequestId, sink: ReplySink) -> Self {
        Self {
            id,
            sink: Some(sink),
            result: std::marker::PhantomData,
        }
    }

    /// Replies with the method's result.
    pub fn ok(mut self, result: &T) {
        let outcome = match serde_json::to_value(result) {
            Ok(value) => Outcome::Result(value),
            Err(error) => Outcome::Error(Error::new(
                ErrorCode::Internal,
                format!("the result could not be written: {error}"),
            )),
        };
        self.send(outcome);
    }

    /// Replies with why the method failed.
    pub fn fail(mut self, code: ErrorCode, message: impl Into<String>) {
        self.send(Outcome::Error(Error::new(code, message)));
    }

    /// Replies with the method's result, or why it failed.
    pub fn reply(self, result: Result<T, Failure>) {
        match result {
            Ok(result) => self.ok(&result),
            Err((code, message)) => self.fail(code, message),
        }
    }

    fn send(&mut self, outcome: Outcome) {
        if let Some(sink) = self.sink.take() {
            sink(&Reply {
                id: Some(self.id),
                outcome,
            });
        }
    }
}

impl<T: Serialize> Drop for Responder<T> {
    fn drop(&mut self) {
        self.send(Outcome::Error(Error::new(
            ErrorCode::Internal,
            "the automation tool dropped the request without replying",
        )));
    }
}

/// Declares the methods: the `Call` enum requests are read into, and, for
/// tests, their TypeScript map.
macro_rules! methods {
    ($(
        $(#[doc = $doc:literal])*
        $name:literal $method:ident => $variant:ident($params:ty) -> $result:ty;
    )*) => {
        /// A method, with its parameters.
        #[derive(Debug, Deserialize)]
        #[serde(tag = "method", content = "params")]
        #[cfg_attr(test, derive(ts_rs::TS))]
        pub enum Call {
            $($(#[doc = $doc])* #[serde(rename = $name)] $variant($params),)*
        }

        /// Visits each method's result, which `Request` and `Reply` don't
        /// name, as `Reply` holds it as JSON.
        #[cfg(test)]
        fn visit_results(visitor: &mut impl ts_rs::TypeVisitor) {
            $(visitor.visit::<$result>();)*
        }

        /// The methods' map, from each method's name to its parameters and
        /// result, in TypeScript.
        #[cfg(test)]
        fn methods_typescript(cfg: &ts_rs::Config) -> String {
            use ts_rs::TS;
            let mut typescript = String::from(
                "/** Each method's parameters and result. */\nexport type Methods = {\n",
            );
            $(typescript.push_str(&format!(
                "  {}: {{params: {}; result: {}}};\n",
                $name,
                <$params as TS>::name(cfg),
                <$result as TS>::name(cfg),
            ));)*
            typescript.push_str("};\n");
            typescript
        }
    };
}

methods! {
    /// The protocol's version, which a client checks before anything else.
    "hello" hello => Hello(Empty) -> Hello;
    /// Starts a compositor, and the app on it, and replies once the app's
    /// window shows and has the keyboard focus, and, for an app that says
    /// so, as a development build of a React Native GTK app does, once it
    /// has drawn its first views.
    "launch" launch => Launch(LaunchParams) -> Launched;
    /// Does what a person does, in order, and replies once it is done.
    "act" act => Act(ActParams) -> Empty;
    /// Waits until the app has settled, or until its time is up, and says
    /// whether it has.
    "settle" settle => Settle(SettleParams) -> Settlement;
    /// Waits until the app has settled, as `settle`, then takes a
    /// screenshot.
    "screenshot" screenshot => Screenshot(ScreenshotParams) -> Screenshot;
    /// Waits until the app has settled, as `settle`, then starts recording
    /// what it shows, until `stopRecording`, and says whether it had
    /// settled.
    "record" record => Record(RecordParams) -> Settlement;
    /// Ends the recording, after the requests that came before it, and
    /// encodes its video, then replies: once the app has exited too, as its
    /// recording ends with it.
    "stopRecording" stop_recording => StopRecording(Empty) -> Recorded;
    /// Waits until the app has settled, as `settle`, then reads its
    /// accessibility tree, as assistive technologies read it, with what it
    /// announced since it started.
    "tree" tree => Tree(TreeParams) -> Tree;
    /// What the clipboard holds, once the app has settled, read as another
    /// app pastes it: what the app copied, which it is asked for, or what
    /// `copy` copied.
    "clipboard" clipboard => Clipboard(SettleParams) -> Clipboard;
    /// The cursor the app shows under the pointer, once it has settled.
    "cursor" cursor => Cursor(SettleParams) -> Cursor;
    /// The app's windows that show, once it has settled.
    "windows" windows => Windows(SettleParams) -> Windows;
    /// What the app shows on the desktop, once it has settled, through the
    /// desktop's portal.
    "desktop" desktop => Desktop(SettleParams) -> Desktop;
    /// Closes the app's windows, as a person does, and replies once it has
    /// exited.
    "close" close => Close(CloseParams) -> Exited;
    /// Waits until the app exits, however it does, while the other requests
    /// go on, and says how it exited: at once, if the last launch's app has
    /// exited already.
    "waitExit" wait_exit => WaitExit(Empty) -> Exited;
    /// The marks GTK and `GLib` made in the last launch's app, for a launch
    /// with `profile`, while it runs and once it has exited.
    "marks" marks => Marks(MarksParams) -> MarkList;
    /// What the app logged, from a point of its log on.
    "logs" logs => Logs(LogsParams) -> LogText;
    /// Waits until the app logs a text, from a point of its log on, while
    /// the requests that act and look go on.
    "waitLog" wait_log => WaitLog(WaitLogParams) -> LogFound;
    /// Stops the app, if it runs, and the automation tool, once it has replied.
    "shutdown" shutdown => Shutdown(Empty) -> Empty;
}

/// Reads a line into a request, or into the reply that says why it can't be
/// read: with the request's id if the line has one.
///
/// # Errors
///
/// The reply to send instead, when the line isn't a request the automation tool has.
pub fn parse_request(line: &str) -> Result<Request, Reply> {
    serde_json::from_str(line).map_err(|error| {
        /// What a request's id can be read from, when the rest of it can't.
        #[derive(Deserialize)]
        struct WithId {
            id: RequestId,
        }
        Reply {
            id: serde_json::from_str::<WithId>(line)
                .ok()
                .map(|request| request.id),
            outcome: Outcome::Error(Error::new(ErrorCode::InvalidRequest, error.to_string())),
        }
    })
}

#[cfg(test)]
mod tests {
    use std::any::TypeId;
    use std::cell::RefCell;
    use std::collections::HashSet;

    use ts_rs::{TS, TypeVisitor};

    use super::*;

    /// The declarations of a type and every type it names, once each, by
    /// name, as ts-rs visits a type's dependencies in no set order.
    struct Declarations<'a> {
        cfg: &'a ts_rs::Config,
        seen: HashSet<TypeId>,
        typescript: BTreeMap<String, String>,
    }

    impl TypeVisitor for Declarations<'_> {
        fn visit<T: TS + 'static + ?Sized>(&mut self) {
            if !self.seen.insert(TypeId::of::<T>()) {
                return;
            }
            // Only declared types have a file of their own; `Option`,
            // `Vec` and the primitives are written where they are used.
            if T::output_path().is_some() {
                self.typescript.insert(T::name(self.cfg), T::decl(self.cfg));
            }
            T::visit_dependencies(self);
            T::visit_generics(self);
        }
    }

    const TYPESCRIPT_FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/protocol.ts");

    /// The protocol in TypeScript, as `protocol.ts` has it.
    fn typescript() -> String {
        let cfg = ts_rs::Config::new().with_large_int("number");
        let mut typescript = String::from(
            "// The automation tool's protocol (src/protocol.rs), which `cargo test` writes.\n\
             // Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.\n\n",
        );
        let mut declarations = Declarations {
            cfg: &cfg,
            seen: HashSet::new(),
            typescript: BTreeMap::new(),
        };
        declarations.visit::<Request>();
        declarations.visit::<Reply>();
        visit_results(&mut declarations);
        for declaration in declarations.typescript.values() {
            typescript.push_str("export ");
            typescript.push_str(declaration);
            typescript.push_str("\n\n");
        }
        typescript.push_str(&methods_typescript(&cfg));
        typescript
    }

    #[test]
    fn typescript_is_current() {
        let expected = typescript();
        if std::env::var_os("UPDATE_PROTOCOL").is_some() {
            std::fs::write(TYPESCRIPT_FILE, &expected).unwrap();
            return;
        }
        let current = std::fs::read_to_string(TYPESCRIPT_FILE).unwrap_or_default();
        assert!(
            current == expected,
            "protocol.ts is out of date: run `UPDATE_PROTOCOL=1 cargo test`"
        );
    }

    /// The replies sent to a sink, as JSON.
    fn recording_sink() -> (ReplySink, Rc<RefCell<Vec<String>>>) {
        let replies = Rc::new(RefCell::new(Vec::new()));
        let sink_replies = replies.clone();
        let sink: ReplySink = Rc::new(move |reply: &Reply| {
            sink_replies
                .borrow_mut()
                .push(serde_json::to_string(reply).unwrap());
        });
        (sink, replies)
    }

    #[test]
    fn a_reply_carries_its_request_s_id() {
        let (sink, replies) = recording_sink();
        Responder::new(7, sink).ok(&Empty {});
        assert_eq!(*replies.borrow(), [r#"{"id":7,"result":{}}"#]);
    }

    #[test]
    fn an_unknown_method_is_an_invalid_request_with_its_id() {
        let reply = parse_request(r#"{"id": 3, "method": "dance", "params": {}}"#).unwrap_err();
        assert_eq!(reply.id, Some(3));
        assert!(matches!(
            reply.outcome,
            Outcome::Error(Error {
                code: ErrorCode::InvalidRequest,
                ..
            })
        ));
    }

    #[test]
    fn a_line_that_is_not_json_is_an_invalid_request_without_an_id() {
        let reply = parse_request("shutdown").unwrap_err();
        assert_eq!(reply.id, None);
    }

    #[test]
    fn windows_are_read_and_written_by_their_ids() {
        let request = parse_request(
            r#"{"id": 1, "method": "act", "params": {"actions": [], "window": "w12"}}"#,
        )
        .unwrap();
        assert!(matches!(
            request.call,
            Call::Act(ActParams {
                window: Some(WindowId(12)),
                ..
            })
        ));
        assert_eq!(serde_json::to_string(&WindowId(3)).unwrap(), r#""w3""#);
        let reply = parse_request(
            r#"{"id": 2, "method": "act", "params": {"actions": [], "window": "12"}}"#,
        )
        .unwrap_err();
        assert_eq!(reply.id, Some(2));
    }

    #[test]
    fn unknown_parameters_are_an_invalid_request() {
        let reply = parse_request(r#"{"id": 1, "method": "shutdown", "params": {"now": true}}"#)
            .unwrap_err();
        assert_eq!(reply.id, Some(1));
    }

    #[test]
    fn a_dropped_responder_replies_with_an_internal_error() {
        let (sink, replies) = recording_sink();
        drop(Responder::<Empty>::new(4, sink));
        assert_eq!(replies.borrow().len(), 1);
        assert!(replies.borrow()[0].starts_with(r#"{"id":4,"error":{"code":"internal""#));
    }
}
