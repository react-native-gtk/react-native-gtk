/**
 * The driver's accessibility reader (accessibility-reader/), which reads the
 * apps on a desktop's accessibility bus as assistive technologies do, over
 * AT-SPI, and records what they announce from the time it starts, and what
 * asks it for their trees.
 */

import childProcess, {type ChildProcess} from 'node:child_process';
import readline from 'node:readline';

// How long the reader may take to start, and to save a tree.
const TIMEOUT_MS = 20_000;

/** A reader on one accessibility bus, which answers one request at a time. */
export class AccessibilityReader {
  #process: ChildProcess;
  #answers: ((answer: string) => void)[] = [];
  // Why the reader stopped, once it has.
  #ended: string | null = null;

  constructor(child: ChildProcess) {
    this.#process = child;
    if (child.stdout != null) {
      readline
        .createInterface({input: child.stdout})
        .on('line', answer => this.#answers.shift()?.(answer));
    }
  }

  /**
   * Starts `executable`, the reader, on the bus at `address`, and resolves to
   * it once it records what the apps announce. `daemons` gets its process.
   */
  static async start(
    executable: string,
    address: string,
    daemons: ChildProcess[],
  ): Promise<AccessibilityReader> {
    const child = childProcess.spawn(executable, [address], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    daemons.push(child);
    const reader = new AccessibilityReader(child);
    let errors = '';
    child.stderr?.setEncoding('utf8').on('data', (data: string) => (errors += data));
    const {promise, resolve, reject} = Promise.withResolvers<void>();
    reader.#answers.push(answer =>
      answer === 'ready' ? resolve() : reject(new Error(`the accessibility reader: ${answer}`)),
    );
    child.on('error', reject);
    child.on('exit', () => {
      reader.#ended = `the accessibility reader stopped${errors !== '' ? `: ${errors.trim()}` : ''}`;
      reject(new Error(reader.#ended));
      for (const answer of reader.#answers.splice(0)) {
        answer(`error ${reader.#ended}`);
      }
    });
    await promise;
    return reader;
  }

  /**
   * Resolves once the reader has saved to `file` the tree of the app process
   * `pid` has on the bus, with what it announced, or rejects with why not.
   */
  tree(pid: number, file: string): Promise<void> {
    if (this.#ended != null) {
      return Promise.reject(new Error(this.#ended));
    }
    const {promise, resolve, reject} = Promise.withResolvers<void>();
    const timer = setTimeout(
      () => reject(new Error('the accessibility reader did not answer')),
      TIMEOUT_MS,
    );
    this.#answers.push(answer => {
      clearTimeout(timer);
      if (answer === 'ok') {
        resolve();
      } else {
        reject(new Error(answer.replace(/^error /, '')));
      }
    });
    this.#process.stdin?.write(`tree ${pid} ${file}\n`);
    return promise;
  }
}
