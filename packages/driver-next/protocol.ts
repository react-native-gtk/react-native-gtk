// The driver's protocol (src/protocol.rs), which `cargo test` writes.
// Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.

export type Request = { id: number, } & ({ "method": "launch", "params": LaunchParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "window", "params": Empty } | { "method": "logs", "params": LogsParams } | { "method": "shutdown", "params": Empty });

export type Call = { "method": "launch", "params": LaunchParams } | { "method": "screenshot", "params": ScreenshotParams } | { "method": "window", "params": Empty } | { "method": "logs", "params": LogsParams } | { "method": "shutdown", "params": Empty };

export type Reply = { id: number | null, } & ({ "result": unknown } | { "error": Error });

export type Outcome = { "result": unknown } | { "error": Error };

export type Error = { code: ErrorCode, message: string, };

export type ErrorCode = "invalid-request" | "busy" | "not-running" | "app-exited" | "timeout" | "no-window" | "unsupported-surface" | "io" | "internal";

export type Empty = Record<symbol, never>;

export type LaunchParams = { argv: Array<string>, env: { [key in string]: string }, cwd?: string, window: WindowMode, output: OutputSize, timeoutMs?: number, };

export type WindowMode = "fullscreen" | "windowed";

export type OutputSize = { width: number, height: number, };

export type Launched = { pid: number, };

export type ScreenshotParams = { file: string, area: ScreenshotArea, };

export type ScreenshotArea = "window" | "screen";

export type WindowGeometry = { x: number, y: number, width: number, height: number, };

export type LogsParams = { from: number, };

export type LogText = { text: string, end: number, };

/** Each method's parameters and result. */
export type Methods = {
  launch: {params: LaunchParams; result: Launched};
  screenshot: {params: ScreenshotParams; result: Empty};
  window: {params: Empty; result: WindowGeometry};
  logs: {params: LogsParams; result: LogText};
  shutdown: {params: Empty; result: Empty};
};
