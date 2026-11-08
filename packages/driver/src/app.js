/**
 * The apps the driver runs: each in a process group of its own, which goes
 * when the driver's process ends, with its log as it grows, and what the
 * host's development aids save on a signal (DevelopmentAids.h): the window's
 * screenshot and its accessibility tree.
 */

'use strict';

const childProcess = require('node:child_process');

/**
 * How an app's run ended: its exit status or signal, or the error that kept
 * it from running, and its output.
 *
 * @typedef {{
 *   error?: Error,
 *   status?: number | null,
 *   signal?: NodeJS.Signals | null,
 *   log: string,
 * }} AppResult
 */

/** @typedef {'screenshot' | 'tree'} CheckpointKind */

// How long the app may take to draw, unless App.attach is told, and to save a
// checkpoint.
const READY_TIMEOUT_MS = 20_000;

// What the host logs (DevelopmentAids.h).
const READY = 'RNGTK_SCREENSHOT_ON_SIGNAL: ready';
const SAVED = {
  screenshot: 'RNGTK_SCREENSHOT: saved',
  tree: 'RNGTK_ACCESSIBILITY_TREE: saved',
};
const SIGNALS = /** @type {const} */ ({screenshot: 'SIGUSR1', tree: 'SIGUSR2'});

// The process groups of the apps running, which go when the driver's process
// ends.
/** @type {Set<number>} */
const running = new Set();
process.on('exit', () => {
  for (const group of running) {
    killGroup(group);
  }
});

/**
 * Kills the process group `group`, which may have gone already.
 *
 * @param {number} group
 */
function killGroup(group) {
  try {
    process.kill(-group, 'SIGKILL');
  } catch {}
}

/**
 * Kills an app and what it started, such as the app a D-Bus session starts.
 *
 * @param {childProcess.ChildProcess} child
 */
function killApp(child) {
  if (child.pid != null) {
    killGroup(child.pid);
  }
}

/**
 * The environment that makes the host save its screenshot to `screenshot`,
 * and, with `tree`, its accessibility tree there, as read on
 * `accessibilityBus`, on the signals App's checkpoints send, rather than quit
 * after them.
 *
 * @param {{screenshot: string, tree?: string, accessibilityBus?: string}} captures
 * @returns {Record<string, string>}
 */
function captureEnv({screenshot, tree, accessibilityBus}) {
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
 * after `timeoutMs`, if it is finite. It runs in a process group of its own. Resolves to how
 * its run ended. `onSpawn` gets the process once it starts, and `onOutput` its
 * output as it comes.
 *
 * @param {string} executable
 * @param {string[]} args
 * @param {Record<string, string>} env
 * @param {number} timeoutMs
 * @param {(child: childProcess.ChildProcess) => void} onSpawn
 * @param {(data: string) => void} onOutput
 * @returns {Promise<AppResult>}
 */
function runApp(executable, args, env, timeoutMs, onSpawn, onOutput) {
  return new Promise(resolve => {
    const child = childProcess.spawn(executable, args, {env, detached: true});
    let log = '';
    /** @param {string} data */
    const append = data => {
      log += data;
      onOutput(data);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = Number.isFinite(timeoutMs) ? setTimeout(() => killApp(child), timeoutMs) : null;
    let settled = false;
    /** @param {Omit<AppResult, 'log'>} result */
    const settle = result => {
      if (!settled) {
        settled = true;
        if (timer != null) {
          clearTimeout(timer);
        }
        running.delete(child.pid ?? 0);
        resolve({...result, log});
      }
    };
    child.on('error', error => settle({error}));
    child.on('spawn', () => {
      running.add(child.pid ?? 0);
      onSpawn(child);
    });
    child.on('close', (status, signal) => settle({status, signal}));
  });
}

/**
 * `log` without what the host logs for App's checkpoints, which says nothing
 * of the app.
 *
 * @param {string} log
 */
function withoutCheckpointLines(log) {
  const lines = new Set([READY, SAVED.screenshot, SAVED.tree]);
  return log
    .split('\n')
    .filter(line => !lines.has(line))
    .join('\n');
}

/** An app's log as it grows, which callers wait for text in. */
class LogWatcher {
  text = '';
  /** @type {{text: string, from: number, found: (end: number) => void}[]} */
  #waiters = [];

  /** @param {string} data */
  append(data) {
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

  /**
   * Resolves to where `text` ends, once the log has it after `from`.
   *
   * @param {string} text
   * @param {number} from
   * @param {number} timeoutMs
   * @returns {Promise<number>}
   */
  waitFor(text, from, timeoutMs) {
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
        found: end => {
          clearTimeout(timer);
          resolve(end);
        },
      });
    });
  }

  /**
   * @param {string} text
   * @param {number} from
   */
  #find(text, from) {
    const index = this.text.indexOf(text, from);
    return index < 0 ? -1 : index + text.length;
  }
}

/**
 * An app running with captureEnv's environment, once its window has the
 * keyboard focus and has drawn React's first views, which takes checkpoints:
 * what the host saves on a signal.
 */
class App {
  /** @type {number} */
  #pid;
  /** @type {InputClient} */
  #input;
  /** @type {LogWatcher} */
  #log;
  // Where in the log each kind of checkpoint was last saved.
  #savedFrom = {screenshot: 0, tree: 0};

  /**
   * @param {number} pid
   * @param {InputClient} input
   * @param {LogWatcher} log
   */
  constructor(pid, input, log) {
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
   *
   * @param {childProcess.ChildProcess} child
   * @param {InputClient} input
   * @param {LogWatcher} log
   * @returns {Promise<App>}
   */
  static async attach(child, input, log, timeoutMs = READY_TIMEOUT_MS) {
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
   *
   * @param {CheckpointKind} kind
   */
  async checkpoint(kind) {
    await this.#input.settle();
    process.kill(this.#pid, SIGNALS[kind]);
    this.#savedFrom[kind] = await this.#log.waitFor(
      SAVED[kind],
      this.#savedFrom[kind],
      READY_TIMEOUT_MS,
    );
  }

  /** Closes the app, as the desktop does. */
  quit() {
    process.kill(this.#pid, 'SIGTERM');
  }
}

/** @typedef {import('./input').InputClient} InputClient */

module.exports = {App, LogWatcher, captureEnv, killApp, runApp, withoutCheckpointLines};
