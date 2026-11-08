/**
 * The apps the driver runs: each in a process group of its own, which goes
 * when the driver's process ends, with its log as it grows, and what the
 * host's development aids save on a signal (DevelopmentAids.h): the window's
 * screenshot and its accessibility tree.
 */

import childProcess, {type ChildProcess} from 'node:child_process';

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

/** What the host saves on a signal: the window's screenshot, or its accessibility tree. */
export type CheckpointKind = 'screenshot' | 'tree';

// How long the app may take to draw, unless App.attach is told, and to save a
// checkpoint.
const READY_TIMEOUT_MS = 20_000;

// What the host logs (DevelopmentAids.h).
const READY = 'RNGTK_SCREENSHOT_ON_SIGNAL: ready';
const SAVED: Record<CheckpointKind, string> = {
  screenshot: 'RNGTK_SCREENSHOT: saved',
  tree: 'RNGTK_ACCESSIBILITY_TREE: saved',
};
const SIGNALS: Record<CheckpointKind, NodeJS.Signals> = {screenshot: 'SIGUSR1', tree: 'SIGUSR2'};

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
 * The environment that makes the host save its screenshot to `screenshot`,
 * and, with `tree`, its accessibility tree there, as read on
 * `accessibilityBus`, on the signals App's checkpoints send, rather than quit
 * after them.
 */
export function captureEnv({
  screenshot,
  tree,
  accessibilityBus,
}: {
  screenshot: string;
  tree?: string;
  accessibilityBus?: string;
}): Record<string, string> {
  return {
    RNGTK_SCREENSHOT: screenshot,
    RNGTK_SCREENSHOT_ON_SIGNAL: '1',
    ...(tree != null && {
      GTK_A11Y: 'atspi',
      AT_SPI_BUS_ADDRESS: accessibilityBus ?? '',
      RNGTK_ACCESSIBILITY_TREE: tree,
    }),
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
  const lines = new Set([READY, ...Object.values(SAVED)]);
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
 * An app running with captureEnv's environment, once its window has the
 * keyboard focus and has drawn React's first views, which takes checkpoints:
 * what the host saves on a signal.
 */
export class App {
  #pid: number;
  #input: InputClient;
  #log: LogWatcher;
  // Where in the log each kind of checkpoint was last saved.
  #savedFrom: Record<CheckpointKind, number> = {screenshot: 0, tree: 0};

  constructor(pid: number, input: InputClient, log: LogWatcher) {
    this.#pid = pid;
    this.#input = input;
    this.#log = log;
  }

  /**
   * Resolves to the app `child` started, once its window has the keyboard
   * focus of the Weston `input` drives and has drawn React's first views, as
   * `log` tells. Its process is `child` or one it started, as a D-Bus session
   * starts the app, which the module answers with. Rejects if it has not
   * drawn in `timeoutMs`.
   */
  static async attach(
    child: ChildProcess,
    input: InputClient,
    log: LogWatcher,
    timeoutMs = READY_TIMEOUT_MS,
  ): Promise<App> {
    const [focused] = await Promise.all([
      input.send(`focus ${child.pid}`, timeoutMs).catch(() => {
        throw new Error(`the app's window did not show in ${timeoutMs / 1000} seconds`);
      }),
      log.waitFor(READY, 0, timeoutMs).catch(() => {
        throw new Error(`the app did not draw its first views in ${timeoutMs / 1000} seconds`);
      }),
    ]);
    return new App(Number(focused.split(' ')[1]), input, log);
  }

  /**
   * Resolves once the host has saved a checkpoint, after the input before it
   * has settled, to the file captureEnv named.
   */
  async checkpoint(kind: CheckpointKind): Promise<void> {
    await this.#input.settle();
    process.kill(this.#pid, SIGNALS[kind]);
    this.#savedFrom[kind] = await this.#log.waitFor(
      SAVED[kind],
      this.#savedFrom[kind],
      READY_TIMEOUT_MS,
    );
  }

  /** Closes the app, as the desktop does. */
  quit(): void {
    process.kill(this.#pid, 'SIGTERM');
  }
}
