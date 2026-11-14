// Runs a scenario's steps (scenario.mts) on its app, through the driver: it
// starts them once the window has the keyboard focus and has drawn React's
// first views, takes each checkpoint, and closes the app.

import type childProcess from 'node:child_process';

import {
  type AccessibilityReader,
  App,
  type CheckpointKind,
  type InputClient,
  type LogWatcher,
} from '@react-native-gtk/driver';

// How long the app may take to log what `until` waits for.
const UNTIL_TIMEOUT_MS = 30_000;

// A checkpoint the steps took: its reference's name, and the file it saved.
export type Checkpoint = {
  kind: CheckpointKind;
  name: string;
  file: string;
  // Whether an earlier checkpoint of the scenario has the name.
  repeat: boolean;
};

// Runs `steps` on the app `child` starts, sending input through `input`,
// then closes it. `accessibility` reads its accessibility trees. Each
// checkpoint is saved to `checkpointFile(name, repeat)`. Resolves to the
// checkpoints.
export async function runSteps(
  steps: string[],
  child: childProcess.ChildProcess,
  input: InputClient,
  log: LogWatcher,
  accessibility: AccessibilityReader | undefined,
  checkpointFile: (kind: CheckpointKind, name: string, repeat: boolean) => string,
): Promise<Checkpoint[]> {
  // The steps the harness runs itself, checked before any runs; the module
  // answers the others, and fails what it does not know.
  for (const step of steps) {
    if (
      /^(wait|until|screenshot|tree|cursor)\b/.test(step) &&
      !/^(wait \d+|until .+|(screenshot|tree) [a-z0-9-]+|cursor [a-z-]+)$/.test(step)
    ) {
      throw new Error(`there is no step "${step}"`);
    }
  }
  const app = await App.attach(child, input, log, {accessibility});
  const checkpoints: Checkpoint[] = [];
  let untilFrom = 0;
  for (const step of steps) {
    const kind = step.split(' ', 1)[0];
    const argument = step.slice(kind.length + 1);
    if (kind === 'wait') {
      await new Promise(resolve => setTimeout(resolve, Number(argument)));
    } else if (kind === 'until') {
      untilFrom = await log.waitFor(argument, untilFrom, UNTIL_TIMEOUT_MS);
    } else if (kind === 'cursor') {
      const cursor = await app.cursor();
      if (cursor !== argument) {
        throw new Error(
          `the cursor under the pointer is ${cursor === '' ? "none of the app's" : `"${cursor}"`}, not "${argument}"`,
        );
      }
    } else if (kind === 'screenshot' || kind === 'tree') {
      const repeat = checkpoints.some(
        checkpoint => checkpoint.kind === kind && checkpoint.name === argument,
      );
      const file = checkpointFile(kind, argument, repeat);
      await app.checkpoint(kind, file);
      checkpoints.push({kind, name: argument, file, repeat});
    } else {
      await input.perform([step]);
    }
  }
  app.quit();
  return checkpoints;
}
