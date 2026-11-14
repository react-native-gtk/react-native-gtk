/**
 * The apps the driver runs: each in a process group of its own, which goes
 * when the driver's process ends, with its log as it grows, and their
 * checkpoints, taken once the host says what the app committed shows
 * (DevelopmentAids.h): the window's screenshot, which the driver's Weston
 * module saves, and its accessibility tree, which the driver's accessibility
 * reader saves, with the cursor under the pointer, which the module names.
 */

import childProcess, {type ChildProcess} from 'node:child_process';
import path from 'node:path';

import type {AccessibilityReader} from './accessibility.ts';
import type {InputClient} from './input.ts';

/**
 * How an app's run ended: its exit status or signal, or the error that kept
 * it from running, and its output.
 */
export type AppResult = {
  error?: Error;
  status?: number | null;
  signal?: NodeJS.Signals | null;
  log: string;
};

/** A checkpoint: the window's screenshot, or its accessibility tree. */
export type CheckpointKind = 'screenshot' | 'tree';

// How long the app may take to draw, unless App.attach is told, and to save a
// checkpoint.
const READY_TIMEOUT_MS = 20_000;

// What the host logs (DevelopmentAids.h): once it has drawn React's first
// views, and, on each SIGUSR1, once what the app committed shows.
const READY = 'RNGTK_DRIVEN: ready';
const DRAWN = 'RNGTK_DRIVEN: drawn';

// The process groups of the apps running, which go when the driver's process
// ends.
const running = new Set<number>();
process.on('exit', () => {
  for (const group of running) {
    killGroup(group);
  }
});

/** Kills the process group `group`, which may have gone already. */
function killGroup(group: number) {
  try {
    process.kill(-group, 'SIGKILL');
  } catch {}
}

/** Kills an app and what it started, such as the app a D-Bus session starts. */
export function killApp(child: ChildProcess): void {
  if (child.pid != null) {
    killGroup(child.pid);
  }
}

/**
 * The environment that makes the host answer the signal App's checkpoints
 * send, and, with `accessibilityBus`, puts the app on that accessibility bus,
 * for its trees.
 */
export function drivenEnv({accessibilityBus}: {accessibilityBus?: string}): Record<string, string> {
  return {
    RNGTK_DRIVEN: '1',
    ...(accessibilityBus != null && {GTK_A11Y: 'atspi', AT_SPI_BUS_ADDRESS: accessibilityBus}),
  };
}

/**
 * Runs an app's executable to its end, or kills it, and what it started,
 * after `timeoutMs`, if it is finite. It runs in a process group of its own.
 * Resolves to how its run ended. `onSpawn` gets the process once it starts,
 * and `onOutput` its output as it comes.
 */
export function runApp(
  executable: string,
  args: string[],
  env: Record<string, string>,
  timeoutMs: number,
  onSpawn: (child: ChildProcess) => void,
  onOutput: (data: string) => void,
): Promise<AppResult> {
  const {promise, resolve} = Promise.withResolvers<AppResult>();
  const child = childProcess.spawn(executable, args, {env, detached: true});
  let log = '';
  const append = (data: string) => {
    log += data;
    onOutput(data);
  };
  child.stdout.setEncoding('utf8').on('data', append);
  child.stderr.setEncoding('utf8').on('data', append);
  const timer = Number.isFinite(timeoutMs) ? setTimeout(() => killApp(child), timeoutMs) : null;
  let settled = false;
  const settle = (result: Omit<AppResult, 'log'>) => {
    if (settled) {
      return;
    }
    settled = true;
    if (timer != null) {
      clearTimeout(timer);
    }
    if (child.pid != null) {
      running.delete(child.pid);
    }
    resolve({...result, log});
  };
  child.on('error', error => settle({error}));
  child.on('spawn', () => {
    if (child.pid != null) {
      running.add(child.pid);
    }
    onSpawn(child);
  });
  child.on('close', (status, signal) => settle({status, signal}));
  return promise;
}

/**
 * `log` without what the host logs for App's checkpoints, which says nothing
 * of the app.
 */
export function withoutCheckpointLines(log: string): string {
  const lines = new Set([READY, DRAWN]);
  return log
    .split('\n')
    .filter(line => !lines.has(line))
    .join('\n');
}

/** An app's log as it grows, which callers wait for text in. */
export class LogWatcher {
  text = '';
  #waiters: {text: string; from: number; found: (end: number) => void}[] = [];

  append(data: string): void {
    this.text += data;
    this.#waiters = this.#waiters.filter(waiter => {
      const end = this.#find(waiter.text, waiter.from);
      if (end < 0) {
        return true;
      }
      waiter.found(end);
      return false;
    });
  }

  /** Resolves to where `text` ends, once the log has it after `from`. */
  waitFor(text: string, from: number, timeoutMs: number): Promise<number> {
    const end = this.#find(text, from);
    if (end >= 0) {
      return Promise.resolve(end);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`the app did not log "${text}" in ${timeoutMs / 1000} seconds`)),
        timeoutMs,
      );
      this.#waiters.push({
        text,
        from,
        found: found => {
          clearTimeout(timer);
          resolve(found);
        },
      });
    });
  }

  #find(text: string, from: number) {
    const index = this.text.indexOf(text, from);
    return index < 0 ? -1 : index + text.length;
  }
}

/**
 * An app running with drivenEnv's environment, once its window has the
 * keyboard focus and has drawn React's first views, which takes checkpoints.
 */
export class App {
  #pid: number;
  #input: InputClient;
  #log: LogWatcher;
  #accessibility: AccessibilityReader | undefined;
  // Where in the log the host last said what the app committed shows.
  #drawnFrom = 0;

  constructor(
    pid: number,
    input: InputClient,
    log: LogWatcher,
    accessibility: AccessibilityReader | undefined,
  ) {
    this.#pid = pid;
    this.#input = input;
    this.#log = log;
    this.#accessibility = accessibility;
  }

  /**
   * Resolves to the app `child` started, once its window has the keyboard
   * focus of the Weston `input` drives and has drawn React's first views, as
   * `log` tells. Its process is `child` or one it started, as a D-Bus session
   * starts the app, which the module answers with. `accessibility` reads its
   * accessibility trees, on the bus drivenEnv was given. Rejects if it has
   * not drawn in `timeoutMs`.
   */
  static async attach(
    child: ChildProcess,
    input: InputClient,
    log: LogWatcher,
    {
      accessibility,
      timeoutMs = READY_TIMEOUT_MS,
    }: {accessibility?: AccessibilityReader; timeoutMs?: number} = {},
  ): Promise<App> {
    const [focused] = await Promise.all([
      input.send(`focus ${child.pid}`, timeoutMs).catch(() => {
        throw new Error(`the app's window did not show in ${timeoutMs / 1000} seconds`);
      }),
      log.waitFor(READY, 0, timeoutMs).catch(() => {
        throw new Error(`the app did not draw its first views in ${timeoutMs / 1000} seconds`);
      }),
    ]);
    return new App(Number(focused.split(' ')[1]), input, log, accessibility);
  }

  /**
   * Resolves once a checkpoint, taken after the input before it has settled,
   * is saved to `file`: the screenshot of the window, with what shows over
   * it, such as a dialog or a menu, or the accessibility tree, with what
   * the app announced.
   */
  async checkpoint(kind: CheckpointKind, file: string): Promise<void> {
    if (kind === 'tree' && this.#accessibility == null) {
      throw new Error('the app has no accessibility bus');
    }
    await this.#settle();
    if (kind === 'screenshot') {
      await this.#input.send(`screenshot ${path.resolve(file)}`);
      return;
    }
    await this.#accessibility?.tree(this.#pid, path.resolve(file));
  }

  /**
   * Resolves, once the input before has settled, to the name of the cursor
   * the app shows under the pointer, as CSS names it, or to an empty string
   * when the pointer is over none of its surfaces.
   */
  async cursor(): Promise<string> {
    await this.#settle();
    return (await this.#input.send('cursor')).slice('ok '.length);
  }

  /** Resolves once the input before has settled, and what it caused shows. */
  async #settle(): Promise<void> {
    await this.#input.settle();
    process.kill(this.#pid, 'SIGUSR1');
    this.#drawnFrom = await this.#log.waitFor(DRAWN, this.#drawnFrom, READY_TIMEOUT_MS);
  }

  /** Closes the app, as the desktop does. */
  quit(): void {
    process.kill(this.#pid, 'SIGTERM');
  }
}
