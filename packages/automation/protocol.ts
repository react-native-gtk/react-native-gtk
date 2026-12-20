// The automation tool's protocol (src/protocol.rs), which `cargo test` writes.
// Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.

export type AccentColor = "blue" | "teal" | "green" | "yellow" | "orange" | "red" | "pink" | "purple" | "slate";

export type AccessibilityTree = { application: Node, announcements: Array<Announcement>, };

export type ActParams = { actions: Array<Action>, window?: WindowId, };

export type Action = { "type": "click", x: number, y: number, button?: MouseButton, count?: number, } | { "type": "drag", from: Point, to: Point, durationMs?: number, button?: MouseButton, } | { "type": "scroll", x: number, y: number, dx?: number, dy?: number, } | { "type": "tap", x: number, y: number, } | { "type": "swipe", from: Point, to: Point, durationMs?: number, finger?: number, } | { "type": "move", x: number, y: number, } | { "type": "button", button: MouseButton, pressed: boolean, } | { "type": "wheel", dx?: number, dy?: number, } | { "type": "key", key: string, pressed: boolean, } | { "type": "keys", combinations: Array<string>, } | { "type": "text", text: string, } | { "type": "touchDown", finger: number, x: number, y: number, } | { "type": "touchMove", finger: number, x: number, y: number, } | { "type": "touchUp", finger: number, } | { "type": "resize", width: number, height: number, } | { "type": "wait", ms: number, } | { "type": "focusMoved" } | { "type": "notification", id: string, button?: string, } | { "type": "open", uris: Array<string>, } | { "type": "activate", action: string, } | { "type": "chooseFiles", paths: Array<string>, } | { "type": "cancelFileChooser" } | { "type": "changeSettings", settings: Settings, } | { "type": "lowMemoryWarning", level: MemoryWarningLevel, } | { "type": "copy", text: string, };

export type Announcement = { politeness: Politeness, text: string, };

export type CaptureArea = "window" | "screen";

export type Clipboard = { copiedBy: ClipboardOwner | null, types: Array<string>, text: string | null, settle: Settlement, };

export type ClipboardOwner = "app" | "automation";

export type CloseParams = { timeoutMs?: number, logout?: boolean, };

export type ColorScheme = "light" | "dark";

export type CompositorKind = "automation" | "mutter";

export type Cursor = { name: string | null, settle: Settlement, };

export type Desktop = { notifications: Array<NotificationInfo>, fileChooser: FileChooserInfo | null, settle: Settlement, };

export type Empty = Record<symbol, never>;

export type Error = { code: ErrorCode, message: string, };

export type ErrorCode = "invalid-request" | "busy" | "not-running" | "app-exited" | "timeout" | "no-window" | "invalid-action" | "unsupported-surface" | "desktop" | "accessibility" | "portal" | "profiler" | "mutter" | "recording" | "io" | "internal";

export type Exited = { code: number | null, signal: number | null, killed: boolean, errors: Array<string>, };

export type FileChooserInfo = { kind: FileChooserKind, title: string, acceptLabel: string | null, multiple: boolean, directory: boolean, filters: Array<FileFilter>, currentFilter: string | null, currentFolder: string | null, currentName: string | null, };

export type FileChooserKind = "open" | "save";

export type FileFilter = { name: string, patterns: Array<string>, };

export type Hello = { protocol: number, automation: string, };

export type Idle = "trim" | "keep";

export type LaunchParams = { argv: Array<string>, env: { [key in string]: string }, cwd?: string, compositor?: CompositorKind, window: WindowMode, output: OutputSize, settings?: Settings, languages?: string, inherit?: Array<string>, accessibility?: boolean, portal?: boolean, windowShadows?: boolean, dbusActivate?: string, open?: Array<string>, profile?: boolean, timeoutMs?: number, };

export type Launched = { pid: number, spawnedUs: number, };

export type LogFound = { end: number, };

export type LogText = { text: string, start: number, end: number, };

export type LogsParams = { from: number, };

export type Mark = { pid: number, group: string, name: string, message: string, atUs: number, durationUs: number, };

export type MarkList = { marks: Array<Mark>, start: number, end: number, };

export type MarksParams = { from: number, };

export type MemoryWarningLevel = "low" | "medium" | "critical";

export type MouseButton = "left" | "right" | "middle" | "back" | "forward";

export type Node = { 
/**
 * What names the object for as long as it lives, in this launch.
 */
ref: NodeRef, 
/**
 * Its role's name, as `button`, `label` or `text box`.
 */
role: string, name?: string, description?: string, states?: Array<State>, 
/**
 * The text a text box shows while it's empty.
 */
placeholder?: string, 
/**
 * Its text, for an object that has text, such as a label or a text box.
 */
text?: Text, 
/**
 * Its value, for an object that has one, such as a slider.
 */
value?: Value, 
/**
 * What assistive technologies can do with it, by the names its actions
 * have, as `view.activate`. None for an object that has no actions.
 */
actions?: Array<string>, 
/**
 * How it relates to other objects, in the order AT-SPI gives.
 */
relations?: Array<Relation>, children?: Array<Node>, };

export type NodeRef = `e${number}`;

export type NotificationAction = { name: string, target: string | null, };

export type NotificationButton = { label: string, action: NotificationAction, };

export type NotificationInfo = { id: string, title: string, body: string | null, priority: NotificationPriority, defaultAction: NotificationAction | null, buttons: Array<NotificationButton>, };

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export type OutputSize = { width: number, height: number, scale?: number, };

export type Pending = "configure" | "animation" | "javascript" | "timer" | "mounting" | "images" | "network";

export type Point = { x: number, y: number, };

export type Politeness = "polite" | "assertive";

export type RecordParams = { area: CaptureArea, window?: WindowId, file: string, idle?: Idle, timeoutMs?: number, };

export type Recorded = { file: string, frames: number, durationMs: number, };

export type Relation = { kind: RelationKind, targets: Array<RelationTarget>, };

export type RelationKind = "labelled-by" | "label-for" | "described-by";

export type RelationTarget = { ref: NodeRef, name?: string, };

export type Reply = { id: number | null, } & ({ "result": unknown } | { "error": Error });

export type Request = { id: number, } & ({ "method": "hello", "params": Empty } | { "method": "launch", "params": LaunchParams } | { "method": "act", "params": ActParams } | { "method": "settle", "params": SettleParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "record", "params": RecordParams } | { "method": "stopRecording", "params": Empty } | { "method": "tree", "params": TreeParams } | { "method": "clipboard", "params": SettleParams } | { "method": "cursor", "params": SettleParams } | { "method": "windows", "params": SettleParams } | { "method": "desktop", "params": SettleParams } | { "method": "close", "params": CloseParams } | { "method": "waitExit", "params": Empty } | { "method": "marks", "params": MarksParams } | { "method": "logs", "params": LogsParams } | { "method": "waitLog", "params": WaitLogParams } | { "method": "shutdown", "params": Empty });

export type Screenshot = { png: string, width: number, height: number, settle: Settlement, };

export type ScreenshotParams = { area: CaptureArea, window?: WindowId, timeoutMs?: number, };

export type Selection = { start: number, end: number, text: string, };

export type Settings = { textScale?: number, fontName?: string, colorScheme?: ColorScheme, accentColor?: AccentColor, highContrast?: boolean, animations?: boolean, reducedMotion?: boolean, overlayScrolling?: boolean, };

export type SettleParams = { timeoutMs?: number, };

export type Settlement = { settled: boolean, exact: boolean, pending: Array<Pending>, errors: Array<string>, };

export type State = "busy" | "checked" | "editable" | "expanded" | "focusable" | "focused" | "modal" | "multi-line" | "pressed" | "selected" | "insensitive" | "indeterminate" | "read-only";

export type Text = { content: string, selection?: Selection, caret: number, wordAtCaret?: string, };

export type Tree = { json?: AccessibilityTree, text?: string, settle: Settlement, };

export type TreeFormat = "json" | "text";

export type TreeParams = { format: TreeFormat, timeoutMs?: number, };

export type Value = { current: number, minimum: number, maximum: number, text?: string, };

export type WaitLogParams = { text: string, from: number, timeoutMs?: number, };

export type WindowGeometry = { x: number, y: number, width: number, height: number, };

export type WindowId = `w${number}`;

export type WindowInfo = { id: WindowId, title: string | null, appId: string | null, parent: WindowId | null, active: boolean, geometry: WindowGeometry, };

export type WindowMode = "fullscreen" | "windowed";

export type Windows = { windows: Array<WindowInfo>, settle: Settlement, };

/** Each method's parameters and result. */
export type Methods = {
  hello: {params: Empty; result: Hello};
  launch: {params: LaunchParams; result: Launched};
  act: {params: ActParams; result: Empty};
  settle: {params: SettleParams; result: Settlement};
  screenshot: {params: ScreenshotParams; result: Screenshot};
  record: {params: RecordParams; result: Settlement};
  stopRecording: {params: Empty; result: Recorded};
  tree: {params: TreeParams; result: Tree};
  clipboard: {params: SettleParams; result: Clipboard};
  cursor: {params: SettleParams; result: Cursor};
  windows: {params: SettleParams; result: Windows};
  desktop: {params: SettleParams; result: Desktop};
  close: {params: CloseParams; result: Exited};
  waitExit: {params: Empty; result: Exited};
  marks: {params: MarksParams; result: MarkList};
  logs: {params: LogsParams; result: LogText};
  waitLog: {params: WaitLogParams; result: LogFound};
  shutdown: {params: Empty; result: Empty};
};
