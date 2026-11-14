// The driver's protocol (src/protocol.rs), which `cargo test` writes.
// Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.

export type Request = { id: number, } & ({ "method": "launch", "params": LaunchParams } | { "method": "act", "params": ActParams } | { "method": "settle", "params": SettleParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "cursor", "params": Empty } | { "method": "window", "params": WindowParams } | { "method": "windows", "params": SettleParams } | { "method": "close", "params": CloseParams } | { "method": "logs", "params": LogsParams } | { "method": "shutdown", "params": Empty });

export type Call = { "method": "launch", "params": LaunchParams } | { "method": "act", "params": ActParams } | { "method": "settle", "params": SettleParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "cursor", "params": Empty } | { "method": "window", "params": WindowParams } | { "method": "windows", "params": SettleParams } | { "method": "close", "params": CloseParams } | { "method": "logs", "params": LogsParams } | { "method": "shutdown", "params": Empty };

export type Reply = { id: number | null, } & ({ "result": unknown } | { "error": Error });

export type Outcome = { "result": unknown } | { "error": Error };

export type Error = { code: ErrorCode, message: string, };

export type ErrorCode = "invalid-request" | "busy" | "not-running" | "app-exited" | "timeout" | "no-window" | "invalid-action" | "unsupported-surface" | "io" | "internal";

export type Empty = Record<symbol, never>;

export type LaunchParams = { argv: Array<string>, env: { [key in string]: string }, cwd?: string, window: WindowMode, output: OutputSize, timeoutMs?: number, };

export type WindowMode = "fullscreen" | "windowed";

export type OutputSize = { width: number, height: number, };

export type Launched = { pid: number, };

export type WindowId = `w${number}`;

export type SettleParams = { timeoutMs?: number, };

export type Settlement = { settled: boolean, exact: boolean, pending: Array<Pending>, };

export type Pending = "configure" | "animation" | "javascript" | "timer" | "mounting" | "images" | "network";

export type ScreenshotParams = { file: string, area: ScreenshotArea, window?: WindowId, timeoutMs?: number, };

export type ScreenshotArea = "window" | "screen";

export type Screenshot = { width: number, height: number, settle: Settlement, };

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

export type Exited = { code: number | null, signal: number | null, killed: boolean, };

export type LogsParams = { from: number, };

export type LogText = { text: string, end: number, };

/** Each method's parameters and result. */
export type Methods = {
  launch: {params: LaunchParams; result: Launched};
  act: {params: ActParams; result: Empty};
  settle: {params: SettleParams; result: Settlement};
  screenshot: {params: ScreenshotParams; result: Screenshot};
  cursor: {params: Empty; result: Cursor};
  window: {params: WindowParams; result: WindowGeometry};
  windows: {params: SettleParams; result: Windows};
  close: {params: CloseParams; result: Exited};
  logs: {params: LogsParams; result: LogText};
  shutdown: {params: Empty; result: Empty};
};
