// The driver (packages/driver-next), which runs the scenarios' apps on a
// headless desktop of its own and drives them with real input: a process
// serving its protocol on its standard input and output, a request on each
// line and a reply on each line, typed by protocol.ts.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

import type {
  Error as ProtocolError,
  ErrorCode,
  Methods,
} from '../../../packages/driver-next/protocol.ts';

/** A request the driver failed, with why. */
export class DriverError extends Error {
  readonly code: ErrorCode;

  constructor(method: string, {code, message}: ProtocolError) {
    super(`${method}: ${message}`);
    this.code = code;
  }
}

/** The driver in the repository's build, `buildDir`, as Debug or Release built it. */
export function driverExecutable(buildDir: string): string | null {
  return (
    ['debug', 'release']
      .map(profile => path.join(buildDir, 'cargo', profile, 'rngtk-driver'))
      .find(file => fs.existsSync(file)) ?? null
  );
}

/** A driver, serving its protocol, which answers requests as they come. */
export class Driver {
  #child: childProcess.ChildProcess;
  #next = 0;
  #pending = new Map<number, {method: string; settle: (reply: Reply) => void}>();
  #ended: string | null = null;

  constructor(executable: string) {
    this.#child = childProcess.spawn(executable, ['serve', '--stdio'], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    readline.createInterface({input: this.#child.stdout!}).on('line', line => {
      const reply = JSON.parse(line) as Reply;
      // Lines without an id are notifications, which nothing subscribes to.
      if (reply.id == null) {
        return;
      }
      const pending = this.#pending.get(reply.id);
      this.#pending.delete(reply.id);
      pending?.settle(reply);
    });
    this.#child.on('exit', (code, signal) => {
      this.#ended = `the driver exited with ${signal ?? code}`;
      for (const {settle} of this.#pending.values()) {
        settle({id: null, error: {code: 'internal', message: this.#ended}});
      }
      this.#pending.clear();
    });
  }

  /** Resolves to the method's result, or rejects with a DriverError. */
  request<M extends keyof Methods>(
    method: M,
    params: Methods[M]['params'],
  ): Promise<Methods[M]['result']> {
    if (this.#ended != null) {
      return Promise.reject(new DriverError(method, {code: 'internal', message: this.#ended}));
    }
    const id = ++this.#next;
    const {promise, resolve, reject} = Promise.withResolvers<Methods[M]['result']>();
    this.#pending.set(id, {
      method,
      settle: reply =>
        'error' in reply
          ? reject(new DriverError(method, reply.error))
          : resolve(reply.result as Methods[M]['result']),
    });
    this.#child.stdin!.write(`${JSON.stringify({id, method, params})}\n`);
    return promise;
  }

  /** Stops the driver, and the app it runs, at once. */
  kill(): void {
    this.#child.kill('SIGKILL');
  }
}

type Reply = {id: number | null} & ({result: unknown} | {error: ProtocolError});
