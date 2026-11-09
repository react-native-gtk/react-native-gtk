// The driver's protocol (src/protocol.rs), which `cargo test` writes.
// Don't edit it: run `UPDATE_PROTOCOL=1 cargo test` once the Rust changes.

export type Request = { id: number, } & ({ "method": "shutdown", "params": Empty });

export type Call = { "method": "shutdown", "params": Empty };

export type Reply = { id: number | null, } & ({ "result": unknown } | { "error": Error });

export type Outcome = { "result": unknown } | { "error": Error };

export type Error = { code: ErrorCode, message: string, };

export type ErrorCode = "invalid-request" | "internal";

export type Empty = Record<symbol, never>;

/** Each method's parameters and result. */
export type Methods = {
  shutdown: {params: Empty; result: Empty};
};
