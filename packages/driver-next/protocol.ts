// The driver's protocol (src/protocol.rs), which `cargo test` writes.
// Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.

export type Request = { id: number, } & ({ "method": "hello", "params": Empty } | { "method": "subscribe", "params": SubscribeParams } | { "method": "launch", "params": LaunchParams } | { "method": "act", "params": ActParams } | { "method": "settle", "params": SettleParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "tree", "params": TreeParams } | { "method": "cursor", "params": Empty } | { "method": "window", "params": WindowParams } | { "method": "windows", "params": SettleParams } | { "method": "close", "params": CloseParams } | { "method": "logs", "params": LogsParams } | { "method": "waitLog", "params": WaitLogParams } | { "method": "shutdown", "params": Empty });

export type Call = { "method": "hello", "params": Empty } | { "method": "subscribe", "params": SubscribeParams } | { "method": "launch", "params": LaunchParams } | { "method": "act", "params": ActParams } | { "method": "settle", "params": SettleParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "tree", "params": TreeParams } | { "method": "cursor", "params": Empty } | { "method": "window", "params": WindowParams } | { "method": "windows", "params": SettleParams } | { "method": "close", "params": CloseParams } | { "method": "logs", "params": LogsParams } | { "method": "waitLog", "params": WaitLogParams } | { "method": "shutdown", "params": Empty };

export type Reply = { id: number | null, } & ({ "result": unknown } | { "error": Error });

export type Outcome = { "result": unknown } | { "error": Error };

export type Error = { code: ErrorCode, message: string, };

export type ErrorCode = "invalid-request" | "busy" | "not-running" | "app-exited" | "timeout" | "no-window" | "invalid-action" | "unsupported-surface" | "desktop" | "accessibility" | "io" | "internal";

export type Empty = Record<symbol, never>;

export type LaunchParams = { argv: Array<string>, env: { [key in string]: string }, cwd?: string, window: WindowMode, output: OutputSize, settings?: Settings, inherit?: Array<string>, accessibility?: boolean, timeoutMs?: number, };

export type Settings = { textScale?: number, colorScheme?: ColorScheme, animations?: boolean, reducedMotion?: boolean, languages?: string, };

export type ColorScheme = "light" | "dark";

export type WindowMode = "fullscreen" | "windowed";

export type OutputSize = { width: number, height: number, };

export type Launched = { pid: number, };

export type WindowId = `w${number}`;

export type SettleParams = { timeoutMs?: number, };

export type Settlement = { settled: boolean, exact: boolean, pending: Array<Pending>, errors: Array<string>, };

export type Pending = "configure" | "animation" | "javascript" | "timer" | "mounting" | "images" | "network";

export type ScreenshotParams = { file: string, area: ScreenshotArea, window?: WindowId, timeoutMs?: number, };

export type ScreenshotArea = "window" | "screen";

export type Screenshot = { width: number, height: number, settle: Settlement, };

export type TreeParams = { format: TreeFormat, file?: string, timeoutMs?: number, };

export type TreeFormat = "json" | "text";

export type Tree = { json?: AccessibilityTree, text?: string, settle: Settlement, };

export type AccessibilityTree = { application: Node, announcements: Array<Announcement>, };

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

export type State = "busy" | "checked" | "editable" | "expanded" | "focusable" | "focused" | "modal" | "multi-line" | "pressed" | "selected" | "insensitive" | "indeterminate" | "read-only";

export type Text = { content: string, selection?: Selection, caret: number, wordAtCaret?: string, };

export type Selection = { start: number, end: number, text: string, };

export type Value = { current: number, minimum: number, maximum: number, text?: string, };

export type Relation = { kind: RelationKind, targets: Array<RelationTarget>, };

export type RelationKind = "labelled-by" | "label-for" | "described-by";

export type RelationTarget = { ref: NodeRef, name?: string, };

export type Announcement = { politeness: Politeness, text: string, };

export type Politeness = "polite" | "assertive";

export type WindowGeometry = { x: number, y: number, width: number, height: number, };

export type WindowParams = { window?: WindowId, timeoutMs?: number, };

export type Windows = { windows: Array<WindowInfo>, };

export type WindowInfo = { id: WindowId, title: string | null, appId: string | null, parent: WindowId | null, active: boolean, geometry: WindowGeometry, };

export type ActParams = { actions: Array<Action>, space: Space, window?: WindowId, };

export type Space = "window" | "screen";

export type Point = { x: number, y: number, };

export type Action = { "type": "click", x: number, y: number, button?: MouseButton, count?: number, } | { "type": "drag", from: Point, to: Point, durationMs?: number, button?: MouseButton, } | { "type": "scroll", x: number, y: number, dx?: number, dy?: number, } | { "type": "tap", x: number, y: number, } | { "type": "swipe", from: Point, to: Point, durationMs?: number, finger?: number, } | { "type": "move", x: number, y: number, } | { "type": "button", button: MouseButton, pressed: boolean, } | { "type": "wheel", dx?: number, dy?: number, } | { "type": "key", key: string, pressed: boolean, } | { "type": "keys", combinations: Array<string>, } | { "type": "text", text: string, } | { "type": "touchDown", finger: number, x: number, y: number, } | { "type": "touchMove", finger: number, x: number, y: number, } | { "type": "touchUp", finger: number, } | { "type": "resize", width: number, height: number, } | { "type": "wait", ms: number, } | { "type": "focusMoved" };

export type MouseButton = "left" | "right" | "middle" | "back" | "forward";

export type Cursor = { name: string | null, };

export type CloseParams = { timeoutMs?: number, };

export type Exited = { code: number | null, signal: number | null, killed: boolean, errors: Array<string>, };

export type LogsParams = { from: number, };

export type LogText = { text: string, start: number, end: number, };

export type WaitLogParams = { text: string, from: number, timeoutMs?: number, };

export type LogFound = { end: number, };

export type Hello = { protocol: number, driver: string, methods: Array<string>, };

export type SubscribeParams = { events: Array<EventName>, };

export type EventName = "exited" | "windowMapped" | "windowUnmapped" | "announced";

export type Notification = { "event": "exited", "params": Exited } | { "event": "windowMapped", "params": WindowInfo } | { "event": "windowUnmapped", "params": WindowUnmapped } | { "event": "announced", "params": Announcement };

export type WindowUnmapped = { id: WindowId, };

/** Each method's parameters and result. */
export type Methods = {
  hello: {params: Empty; result: Hello};
  subscribe: {params: SubscribeParams; result: Empty};
  launch: {params: LaunchParams; result: Launched};
  act: {params: ActParams; result: Empty};
  settle: {params: SettleParams; result: Settlement};
  screenshot: {params: ScreenshotParams; result: Screenshot};
  tree: {params: TreeParams; result: Tree};
  cursor: {params: Empty; result: Cursor};
  window: {params: WindowParams; result: WindowGeometry};
  windows: {params: SettleParams; result: Windows};
  close: {params: CloseParams; result: Exited};
  logs: {params: LogsParams; result: LogText};
  waitLog: {params: WaitLogParams; result: LogFound};
  shutdown: {params: Empty; result: Empty};
};
