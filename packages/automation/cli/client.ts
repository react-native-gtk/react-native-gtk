/**
 * A client of the automation tool's protocol (protocol.ts): a request on each line, and
 * a reply on each line, typed by the protocol's methods. It speaks to a
 * automation tool it starts, on the automation tool's standard input and output, as the
 * screenshot tests and the benchmarks do, or to a session, on its socket, as
 * `drive-gtk`'s commands do.
 */

import childProcess from 'node:child_process';
import net from 'node:net';
import readline from 'node:readline';
import type {Readable, Writable} from 'node:stream';

import type {Error as ProtocolError, ErrorCode, Methods, Reply} from '../protocol.ts';

/** A request the automation tool failed, with why. */
export class AutomationError extends Error {
  readonly code: ErrorCode;

  constructor(method: string, {code, message}: ProtocolError) {
    super(message);
    this.name = `AutomationError (${method})`;
    this.code = code;
  }
}

/** Requests to an automation tool, which may overlap: each reply comes by its id. */
export class Automation {
  #output: Writable;
  #close: () => void;
  #next = 0;
  #pending = new Map<number, (reply: Reply) => void>();
  #ended: string | null = null;

  private constructor(input: Readable, output: Writable, close: () => void) {
    this.#output = output;
    this.#close = close;
    readline.createInterface({input}).on('line', line => {
      const reply = JSON.parse(line) as Reply;
      // A reply with a null id answers a request the automation tool couldn't read.
      if (reply.id !== null) {
        this.#pending.get(reply.id)?.(reply);
        this.#pending.delete(reply.id);
      }
    });
    input.once('close', () => this.#end('the automation tool has gone'));
  }

  /** Starts the automation tool, `executable`, serving on its standard input and output. */
  static spawn(executable: string): Automation {
    const child = childProcess.spawn(executable, ['serve', '--stdio'], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    // Its input's end stops it, and its app, as `shutdown` does, and it
    // removes its desktop.
    const automation = new Automation(child.stdout, child.stdin, () => child.stdin.end());
    child.once('error', error =>
      automation.#end(`the automation tool did not start: ${error.message}`),
    );
    return automation;
  }

  /** Connects to a session's socket, or resolves to null if nothing listens there. */
  static async connect(socket: string): Promise<Automation | null> {
    const connection = net.connect(socket);
    try {
      await new Promise<void>((resolve, reject) => {
        connection.once('connect', resolve);
        connection.once('error', reject);
      });
    } catch (error) {
      const {code} = error as NodeJS.ErrnoException;
      if (code === 'ENOENT' || code === 'ECONNREFUSED') {
        return null;
      }
      throw error;
    }
    connection.on('error', () => {});
    return new Automation(connection, connection, () => connection.end());
  }

  /** Resolves to the method's result, or rejects with an AutomationError. */
  request<M extends keyof Methods>(
    method: M,
    params: Methods[M]['params'],
  ): Promise<Methods[M]['result']> {
    if (this.#ended != null) {
      return Promise.reject(new AutomationError(method, {code: 'internal', message: this.#ended}));
    }
    const id = ++this.#next;
    const {promise, resolve, reject} = Promise.withResolvers<Methods[M]['result']>();
    this.#pending.set(id, reply =>
      'error' in reply
        ? reject(new AutomationError(method, reply.error))
        : resolve((reply as {result: unknown}).result as Methods[M]['result']),
    );
    this.#output.write(`${JSON.stringify({id, method, params})}\n`);
    return promise;
  }

  /** Stops speaking to the automation tool: a session goes on; an automation tool it started stops. */
  close(): void {
    this.#close();
  }

  #end(why: string) {
    this.#ended ??= why;
    for (const settle of this.#pending.values()) {
      settle({id: 0, error: {code: 'internal', message: this.#ended}});
    }
    this.#pending.clear();
  }
}
