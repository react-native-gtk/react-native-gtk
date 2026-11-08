// Runs a scenario's steps (scenario.mts) on its app, which the host's
// RNGTK_SCREENSHOT_ON_SIGNAL leaves to it: it starts them once the window
// has the keyboard focus and has drawn React's first views, takes each
// checkpoint through the host's signals, and closes the app.

import type childProcess from 'node:child_process';
import fs from 'node:fs';

import type {InputClient} from './input.mts';

// Between input commands, and after the last before a checkpoint, for the app
// to settle.
const TIME_BETWEEN_EVENTS_MS = 30;
const INPUT_SETTLE_MS = 600;
// How long the app may take to draw, and to log what `until` waits for.
const READY_TIMEOUT_MS = 20_000;
const UNTIL_TIMEOUT_MS = 30_000;

// What the host logs (DevelopmentAids.h).
const READY = 'RNGTK_SCREENSHOT_ON_SIGNAL: ready';
const SAVED = {
  screenshot: 'RNGTK_SCREENSHOT: saved',
  tree: 'RNGTK_ACCESSIBILITY_TREE: saved',
};
const SIGNALS = {screenshot: 'SIGUSR1', tree: 'SIGUSR2'} as const;

export type CheckpointKind = 'screenshot' | 'tree';

// A checkpoint the steps took: its reference's name, and the file it saved.
export type Checkpoint = {
  kind: CheckpointKind;
  name: string;
  file: string;
  // Whether an earlier checkpoint of the scenario has the name.
  repeat: boolean;
};

// The app's log as it grows, which steps wait for text in.
export class LogWatcher {
  text = '';
  #waiters: {text: string; from: number; found: (end: number) => void}[] = [];

  append(data: string) {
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

  // Resolves to where `text` ends, once the log has it after `from`.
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
        found: end => {
          clearTimeout(timer);
          resolve(end);
        },
      });
    });
  }

  #find(text: string, from: number): number {
    const index = this.text.indexOf(text, from);
    return index < 0 ? -1 : index + text.length;
  }
}

// Runs `steps` on the app `child` starts, sending input through `input`,
// then closes it. The host saves each checkpoint to `captures`, from which it
// moves to `checkpointFile(name, repeat)`. Resolves to the checkpoints.
export async function runSteps(
  steps: string[],
  child: childProcess.ChildProcess,
  input: InputClient,
  log: LogWatcher,
  captures: Record<CheckpointKind, string>,
  checkpointFile: (kind: CheckpointKind, name: string, repeat: boolean) => string,
): Promise<Checkpoint[]> {
  // The steps the harness runs itself, checked before any runs; the module
  // answers the others, and fails what it does not know.
  for (const step of steps) {
    if (
      /^(wait|until|screenshot|tree)\b/.test(step) &&
      !/^(wait \d+|until .+|(screenshot|tree) [a-z0-9-]+)$/.test(step)
    ) {
      throw new Error(`there is no step "${step}"`);
    }
  }
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  // The app's own process, which the module answers with: `child` or one it
  // started, as a D-Bus session starts the app.
  const [focused] = await Promise.all([
    input.send(`focus ${child.pid}`),
    log.waitFor(READY, 0, READY_TIMEOUT_MS),
  ]);
  const app = Number(focused.split(' ')[1]);
  const checkpoints: Checkpoint[] = [];
  let untilFrom = 0;
  const savedFrom = {screenshot: 0, tree: 0};
  let settled = true;
  for (const step of steps) {
    const kind = step.split(' ', 1)[0];
    const argument = step.slice(kind.length + 1);
    if (kind === 'wait') {
      await pause(Number(argument));
    } else if (kind === 'until') {
      untilFrom = await log.waitFor(argument, untilFrom, UNTIL_TIMEOUT_MS);
    } else if (kind === 'screenshot' || kind === 'tree') {
      if (!settled) {
        await pause(INPUT_SETTLE_MS);
        settled = true;
      }
      process.kill(app, SIGNALS[kind]);
      savedFrom[kind] = await log.waitFor(SAVED[kind], savedFrom[kind], READY_TIMEOUT_MS);
      const repeat = checkpoints.some(
        checkpoint => checkpoint.kind === kind && checkpoint.name === argument,
      );
      const file = checkpointFile(kind, argument, repeat);
      fs.renameSync(captures[kind], file);
      checkpoints.push({kind, name: argument, file, repeat});
    } else {
      await input.send(step);
      await pause(TIME_BETWEEN_EVENTS_MS);
      settled = false;
    }
  }
  process.kill(app, 'SIGTERM');
  return checkpoints;
}
