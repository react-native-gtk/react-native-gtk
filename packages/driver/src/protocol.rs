//! The driver's protocol, which everything that drives it speaks: JSON, a
//! request on each line and a reply on each line, as `serve --stdio` reads
//! and writes them.
//!
//! A request names a method, with its parameters:
//! `{"id": 1, "method": "shutdown", "params": {}}`. Its reply carries its id,
//! and its result or why it failed: `{"id": 1, "result": {}}`, or
//! `{"id": 1, "error": {"code": "invalid-request", "message": "..."}}`. A
//! request the driver can't read gets a reply with a null id.
//!
//! The driver also sends notifications, lines without an id, of what
//! happens on its own, such as the app's exit, once `subscribe` asks for
//! them: `{"event": "exited", "params": {...}}`. A client starts with
//! `hello`, which says the protocol's version.
//!
//! `cargo test` writes these types in TypeScript, in `protocol.ts`, for the
//! tests' harness, and fails if that file is out of date.

use std::collections::BTreeMap;
use std::rc::Rc;

use serde::{Deserialize, Serialize};

pub use crate::accessibility::tree::{AccessibilityTree, Announcement};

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
/// driver couldn't read.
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

/// What kind of failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ErrorCode {
    /// The request isn't JSON, or names no method the driver has, or its
    /// parameters aren't the method's.
    InvalidRequest,
    /// An app runs already: the driver runs one at a time.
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
    /// A file couldn't be read or written, or a process started.
    Io,
    /// The driver failed in a way it shouldn't, which is the driver's bug.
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
/// runs, how its windows show, the output's size, the desktop's settings,
/// whether its accessibility tree is to be read, and how long its window may
/// take to show, 20 seconds unless given.
///
/// The app runs with the desktop's environment (desktop.rs): a home of its
/// own, GTK's settings from `settings` alone, GNOME's fonts alone, GTK's
/// Vulkan renderer on Mesa's software driver; then `env`, which may change
/// it, as `PATH` is the caller's to give, and the variables of the driver's
/// own environment `inherit` names, as a session in an app's sandbox gives it
/// the sandbox's `PATH`; then the compositor's `WAYLAND_DISPLAY` and
/// `XDG_RUNTIME_DIR`.
///
/// With `accessibility`, the app runs on an accessibility bus of its own,
/// with AT-SPI's registry, as on a desktop with a screen reader:
/// `GTK_A11Y` and `AT_SPI_BUS_ADDRESS` are added to its environment.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LaunchParams {
    pub argv: Vec<String>,
    pub env: BTreeMap<String, String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub cwd: Option<String>,
    pub window: WindowMode,
    pub output: OutputSize,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub settings: Option<Settings>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub inherit: Option<Vec<String>>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub accessibility: Option<bool>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub timeout_ms: Option<u32>,
}

/// The desktop's settings, as a person sets them in GNOME's settings: how
/// much larger text is, 1.25 for Large Text, 1 unless given; the color
/// scheme, light unless given; whether animations are on and motion is
/// reduced, neither unless given, as animations draw differently each run;
/// and the person's languages, as `LANGUAGE` lists them, `de:fr`.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Settings {
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub text_scale: Option<f64>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub color_scheme: Option<ColorScheme>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub animations: Option<bool>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub reduced_motion: Option<bool>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub languages: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ColorScheme {
    Light,
    Dark,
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

/// The output's size, in pixels.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct OutputSize {
    pub width: u16,
    pub height: u16,
}

/// The app `launch` started.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Launched {
    pub pid: u32,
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
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SettleParams {
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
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

/// `screenshot`'s parameters: the PNG file to save, what it shows, and, for
/// a window's, which window, the app's main window unless given; and how
/// long to wait for the app to settle first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ScreenshotParams {
    pub file: String,
    pub area: ScreenshotArea,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub window: Option<WindowId>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub timeout_ms: Option<u32>,
}

/// A screenshot saved: its size in pixels, and whether the app had settled
/// when it was taken.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Screenshot {
    pub width: u32,
    pub height: u32,
    pub settle: Settlement,
}

/// What a screenshot shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ScreenshotArea {
    /// A window of the app, its title bar included and its shadow left out,
    /// with what of the app shows over it, such as a dialog or a menu, and
    /// transparent where nothing does.
    Window,
    /// The whole screen.
    Screen,
}

/// `tree`'s parameters: whether to reply with the tree as data or as the
/// tests' references write it, the file to save it to instead, if any, and
/// how long to wait for the app to settle first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TreeParams {
    pub format: TreeFormat,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub file: Option<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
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

/// The app's accessibility tree, in the format asked for, unless it was
/// saved to a file; and whether the app had settled when it was read.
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

/// `window`'s parameters: which window, the app's main window unless given,
/// and how long to wait for the app to settle first, as `settle` waits.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WindowParams {
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub window: Option<WindowId>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub timeout_ms: Option<u32>,
}

/// The app's windows that show, in the order they first showed.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Windows {
    pub windows: Vec<WindowInfo>,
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

/// `act`'s parameters: what a person does, in order; whether the points in
/// it are a window's, from its top left corner, as its screenshots show it,
/// or the screen's; and which window they and `resize` mean, the app's main
/// window unless given.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ActParams {
    pub actions: Vec<Action>,
    pub space: Space,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub window: Option<WindowId>,
}

/// Whose coordinates a point is in.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Space {
    /// A window's, from the top left corner of its window geometry.
    Window,
    /// The screen's.
    Screen,
}

/// A point, in the coordinates `act`'s `space` says.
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
/// driver sends it.
#[derive(Debug, Clone, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Action {
    /// Moves the pointer to a point, and clicks a button there, `count`
    /// times, 2 for a double click: the left button, once, unless given.
    /// Each click holds the button for 50 ms, as a person's quick click
    /// does, and a double click's clicks are 50 ms apart.
    Click {
        x: i32,
        y: i32,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        button: Option<MouseButton>,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        count: Option<u32>,
    },
    /// Presses a button at `from`, moves the pointer to `to` in `durationMs`,
    /// and releases it there: the left button, in 300 ms, unless given.
    Drag {
        from: Point,
        to: Point,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        duration_ms: Option<u32>,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        button: Option<MouseButton>,
    },
    /// Moves the pointer to a point, and turns the wheel there, a click at
    /// each of the output's refreshes: down for a positive `dy`, right for a
    /// positive `dx`.
    Scroll {
        x: i32,
        y: i32,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        dx: Option<i32>,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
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
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        duration_ms: Option<u32>,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        finger: Option<u32>,
    },
    /// Moves the pointer to a point.
    Move { x: i32, y: i32 },
    /// Presses or releases a mouse button where the pointer is.
    Button { button: MouseButton, pressed: bool },
    /// Turns the wheel, in clicks: down for a positive `dy`, right for a
    /// positive `dx`.
    Wheel {
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        dx: Option<i32>,
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        dy: Option<i32>,
    },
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
/// is over none of its surfaces.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Cursor {
    pub name: Option<String>,
}

/// `close`'s parameters: how long the app may take to exit once its windows
/// are closed, 10 seconds unless given, after which it is killed.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct CloseParams {
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub timeout_ms: Option<u32>,
}

/// How the app exited: its exit code, or the signal that ended it, whether
/// the driver killed it, as it was still running when `close`'s time was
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
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WaitLogParams {
    pub text: String,
    pub from: u64,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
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
/// as the driver keeps the last 16 MiB or so, to `end`.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LogText {
    pub text: String,
    pub start: u64,
    pub end: u64,
}

/// `hello`'s result: the protocol's version, the driver's, and the methods
/// it answers.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Hello {
    pub protocol: u32,
    pub driver: String,
    pub methods: Vec<String>,
}

/// `subscribe`'s parameters: the notifications to send from now on, in
/// place of those asked for before.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SubscribeParams {
    pub events: Vec<EventName>,
}

/// A notification's kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum EventName {
    Exited,
    WindowMapped,
    WindowUnmapped,
    Announced,
}

/// What the driver says on its own, once `subscribe` has asked for it.
#[derive(Debug, Serialize)]
#[serde(tag = "event", content = "params", rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Notification {
    /// The app exited, on its own, once `close` closed its windows, or as
    /// the driver killed it.
    Exited(Exited),
    /// A window of the app showed.
    WindowMapped(WindowInfo),
    /// A window of the app no longer shows.
    WindowUnmapped(WindowUnmapped),
    /// The app announced something to assistive technologies, as an app
    /// launched with `accessibility` does.
    Announced(Announcement),
}

impl Notification {
    pub fn name(&self) -> EventName {
        match self {
            Notification::Exited(_) => EventName::Exited,
            Notification::WindowMapped(_) => EventName::WindowMapped,
            Notification::WindowUnmapped(_) => EventName::WindowUnmapped,
            Notification::Announced(_) => EventName::Announced,
        }
    }
}

/// The window that no longer shows.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WindowUnmapped {
    pub id: WindowId,
}

/// Where replies go: the line the server writes for each.
pub type ReplySink = Rc<dyn Fn(&Reply)>;
/// Where notifications go: the line the server writes for each.
pub type NotificationSink = Rc<dyn Fn(&Notification)>;

/// What replies to one request, with a result of type `T`, now or later. If
/// it's dropped without replying, it replies with an internal error, so a
/// request is never left without its reply.
pub struct Responder<T: Serialize> {
    id: RequestId,
    sink: Option<ReplySink>,
    result: std::marker::PhantomData<T>,
}

impl<T: Serialize> Responder<T> {
    fn new(id: RequestId, sink: ReplySink) -> Self {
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
            "the driver dropped the request without replying",
        )));
    }
}

/// Declares the methods: the `Call` enum requests are read into, the
/// `Handler` trait that answers them, `dispatch`, which calls the handler's
/// method for a request, and, for tests, their TypeScript map.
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

        /// What answers each method, with its parameters, and what replies to
        /// it, now or later.
        pub trait Handler {
            $($(#[doc = $doc])* fn $method(&mut self, params: $params, reply: Responder<$result>);)*
        }

        /// The methods' names.
        pub const METHODS: &[&str] = &[$($name),*];

        /// Calls the method `request` names on `handler`, which replies to
        /// `sink`.
        pub fn dispatch(handler: &mut impl Handler, request: Request, sink: &ReplySink) {
            match request.call {
                $(Call::$variant(params) => {
                    handler.$method(params, Responder::new(request.id, sink.clone()));
                })*
            }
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
    /// Which notifications the driver sends from now on.
    "subscribe" subscribe => Subscribe(SubscribeParams) -> Empty;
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
    /// Waits until the app has settled, as `settle`, then saves a
    /// screenshot.
    "screenshot" screenshot => Screenshot(ScreenshotParams) -> Screenshot;
    /// Waits until the app has settled, as `settle`, then reads its
    /// accessibility tree, as assistive technologies read it, with what it
    /// announced since it started.
    "tree" tree => Tree(TreeParams) -> Tree;
    /// The cursor the app shows under the pointer.
    "cursor" cursor => Cursor(Empty) -> Cursor;
    /// Where a window of the app is on the screen, once it has settled.
    "window" window => Window(WindowParams) -> WindowGeometry;
    /// The app's windows that show, once it has settled.
    "windows" windows => Windows(SettleParams) -> Windows;
    /// Closes the app's windows, as a person does, and replies once it has
    /// exited.
    "close" close => Close(CloseParams) -> Exited;
    /// What the app logged, from a point of its log on.
    "logs" logs => Logs(LogsParams) -> LogText;
    /// Waits until the app logs a text, from a point of its log on, while
    /// the requests that act and look go on.
    "waitLog" wait_log => WaitLog(WaitLogParams) -> LogFound;
    /// Stops the app, if it runs, and the driver, once it has replied.
    "shutdown" shutdown => Shutdown(Empty) -> Empty;
}

/// Reads a line into a request, or into the reply that says why it can't be
/// read: with the request's id if the line has one.
///
/// # Errors
///
/// The reply to send instead, when the line isn't a request the driver has.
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
    use std::cell::RefCell;

    use ts_rs::TS;

    use super::*;
    use crate::accessibility::tree::{
        Node, NodeRef, Politeness, Relation, RelationKind, RelationTarget, Selection, State, Text,
        Value,
    };

    const TYPESCRIPT_FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/protocol.ts");

    /// The protocol in TypeScript, as `protocol.ts` has it.
    fn typescript() -> String {
        let cfg = ts_rs::Config::new().with_large_int("number");
        let mut typescript = String::from(
            "// The driver's protocol (src/protocol.rs), which `cargo test` writes.\n\
             // Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.\n\n",
        );
        for declaration in [
            Request::decl(&cfg),
            Call::decl(&cfg),
            Reply::decl(&cfg),
            Outcome::decl(&cfg),
            Error::decl(&cfg),
            ErrorCode::decl(&cfg),
            Empty::decl(&cfg),
            LaunchParams::decl(&cfg),
            Settings::decl(&cfg),
            ColorScheme::decl(&cfg),
            WindowMode::decl(&cfg),
            OutputSize::decl(&cfg),
            Launched::decl(&cfg),
            WindowId::decl(&cfg),
            SettleParams::decl(&cfg),
            Settlement::decl(&cfg),
            Pending::decl(&cfg),
            ScreenshotParams::decl(&cfg),
            ScreenshotArea::decl(&cfg),
            Screenshot::decl(&cfg),
            TreeParams::decl(&cfg),
            TreeFormat::decl(&cfg),
            Tree::decl(&cfg),
            AccessibilityTree::decl(&cfg),
            Node::decl(&cfg),
            NodeRef::decl(&cfg),
            State::decl(&cfg),
            Text::decl(&cfg),
            Selection::decl(&cfg),
            Value::decl(&cfg),
            Relation::decl(&cfg),
            RelationKind::decl(&cfg),
            RelationTarget::decl(&cfg),
            Announcement::decl(&cfg),
            Politeness::decl(&cfg),
            WindowGeometry::decl(&cfg),
            WindowParams::decl(&cfg),
            Windows::decl(&cfg),
            WindowInfo::decl(&cfg),
            ActParams::decl(&cfg),
            Space::decl(&cfg),
            Point::decl(&cfg),
            Action::decl(&cfg),
            MouseButton::decl(&cfg),
            Cursor::decl(&cfg),
            CloseParams::decl(&cfg),
            Exited::decl(&cfg),
            LogsParams::decl(&cfg),
            LogText::decl(&cfg),
            WaitLogParams::decl(&cfg),
            LogFound::decl(&cfg),
            Hello::decl(&cfg),
            SubscribeParams::decl(&cfg),
            EventName::decl(&cfg),
            Notification::decl(&cfg),
            WindowUnmapped::decl(&cfg),
        ] {
            typescript.push_str("export ");
            typescript.push_str(&declaration);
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

    /// A handler that keeps what it was called with.
    #[derive(Default)]
    struct Recorder {
        shutdowns: usize,
    }

    impl Handler for Recorder {
        fn hello(&mut self, _params: Empty, reply: Responder<Hello>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn subscribe(&mut self, _params: SubscribeParams, reply: Responder<Empty>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn tree(&mut self, _params: TreeParams, reply: Responder<Tree>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn launch(&mut self, _params: LaunchParams, reply: Responder<Launched>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn act(&mut self, _params: ActParams, reply: Responder<Empty>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn settle(&mut self, _params: SettleParams, reply: Responder<Settlement>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn screenshot(&mut self, _params: ScreenshotParams, reply: Responder<Screenshot>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn cursor(&mut self, _params: Empty, reply: Responder<Cursor>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn window(&mut self, _params: WindowParams, reply: Responder<WindowGeometry>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn windows(&mut self, _params: SettleParams, reply: Responder<Windows>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn close(&mut self, _params: CloseParams, reply: Responder<Exited>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn logs(&mut self, _params: LogsParams, reply: Responder<LogText>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn wait_log(&mut self, _params: WaitLogParams, reply: Responder<LogFound>) {
            reply.fail(ErrorCode::Internal, "not recorded");
        }

        fn shutdown(&mut self, _params: Empty, reply: Responder<Empty>) {
            self.shutdowns += 1;
            reply.ok(&Empty {});
        }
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
    fn dispatches_a_request_and_replies_with_its_id() {
        let (sink, replies) = recording_sink();
        let mut handler = Recorder::default();
        let request = parse_request(r#"{"id": 7, "method": "shutdown", "params": {}}"#).unwrap();
        dispatch(&mut handler, request, &sink);
        assert_eq!(handler.shutdowns, 1);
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
        let request =
            parse_request(r#"{"id": 1, "method": "window", "params": {"window": "w12"}}"#).unwrap();
        assert!(matches!(
            request.call,
            Call::Window(WindowParams {
                window: Some(WindowId(12)),
                ..
            })
        ));
        assert_eq!(serde_json::to_string(&WindowId(3)).unwrap(), r#""w3""#);
        let reply = parse_request(r#"{"id": 2, "method": "window", "params": {"window": "12"}}"#)
            .unwrap_err();
        assert_eq!(reply.id, Some(2));
    }

    #[test]
    fn notifications_are_lines_without_an_id() {
        let notification = Notification::Announced(Announcement {
            politeness: Politeness::Assertive,
            text: "Saved".into(),
        });
        assert_eq!(notification.name(), EventName::Announced);
        assert_eq!(
            serde_json::to_string(&notification).unwrap(),
            r#"{"event":"announced","params":{"politeness":"assertive","text":"Saved"}}"#
        );
        let notification = Notification::WindowUnmapped(WindowUnmapped { id: WindowId(2) });
        assert_eq!(
            serde_json::to_string(&notification).unwrap(),
            r#"{"event":"windowUnmapped","params":{"id":"w2"}}"#
        );
        let request = parse_request(
            r#"{"id": 1, "method": "subscribe", "params": {"events": ["exited", "announced"]}}"#,
        )
        .unwrap();
        assert!(matches!(
            request.call,
            Call::Subscribe(SubscribeParams { events }) if events == [EventName::Exited, EventName::Announced]
        ));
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
