// Runs a scenario's steps (scenario.mts) on its app, through the driver,
// once the app runs. As a person looks before each gesture, a click, a drag,
// a scroll, a tap, a swipe, keys or a notification's press, the app settles first, so a click lands
// on what the last one showed; the actions a device sends, a move, a press
// or a release of a button, a key or a finger, and waits, go as they come,
// for what acts while the app moves on purpose. The checkpoints are taken
// once the app has settled.

import fs from 'node:fs';

import {
  fileChooserText,
  notificationsText,
  type Action,
  type Driver,
} from '@react-native-gtk/driver';
import type {Step} from './scenario.mts';

// How long the app may take to log what `until` waits for.
const UNTIL_TIMEOUT_MS = 30_000;
// The actions a person looks before.
const GESTURES = new Set<Action['type']>([
  'click',
  'drag',
  'scroll',
  'tap',
  'swipe',
  'keys',
  'text',
  'notification',
]);

// A checkpoint the steps took: its reference's name, and the file it saved.
export type Checkpoint = {
  kind: 'screenshot' | 'tree' | 'notifications' | 'file-chooser';
  name: string;
  file: string;
  // Whether an earlier checkpoint of the scenario has the name.
  repeat: boolean;
};

// The extension of a checkpoint's file, and of its reference.
export function checkpointExtension(kind: Checkpoint['kind']): string {
  return kind === 'screenshot' ? 'png' : kind === 'tree' ? 'txt' : `${kind}.txt`;
}

// Runs `steps` on the app `driver` runs. Each checkpoint is saved to
// `checkpointFile(kind, name, repeat)`, once the app has settled, which it
// must, unless it `moves` without end, as a spinner turns. Resolves to the
// checkpoints, and the errors the app logged while they were taken, or
// rejects with why a step failed.
export async function runSteps(
  driver: Driver,
  steps: Step[],
  moves: boolean,
  checkpointFile: (kind: Checkpoint['kind'], name: string, repeat: boolean) => string,
): Promise<{checkpoints: Checkpoint[]; errors: string[]}> {
  const checkpoints: Checkpoint[] = [];
  const errors: string[] = [];
  let actions: Action[] = [];
  let untilFrom = 0;
  // Sends the actions in a row, once a step that isn't one comes.
  const act = async () => {
    if (actions.length > 0) {
      await driver.request('act', {actions});
      actions = [];
    }
  };
  for (const step of steps) {
    if (typeof step !== 'string') {
      if (GESTURES.has(step.type)) {
        await act();
        errors.push(...(await driver.request('settle', {})).errors);
      }
      actions.push(step);
      continue;
    }
    await act();
    const kind = step.split(' ', 1)[0];
    const argument = step.slice(kind.length + 1);
    if (kind === 'until') {
      ({end: untilFrom} = await driver.request('waitLog', {
        text: argument,
        from: untilFrom,
        timeoutMs: UNTIL_TIMEOUT_MS,
      }));
    } else if (kind === 'cursor') {
      errors.push(...(await driver.request('settle', {})).errors);
      const {name} = await driver.request('cursor', {});
      if (name !== argument) {
        throw new Error(
          `the cursor under the pointer is ${name == null ? "over none of the app's surfaces" : `"${name}"`}, not "${argument}"`,
        );
      }
    } else if (
      kind === 'screenshot' ||
      kind === 'tree' ||
      kind === 'notifications' ||
      kind === 'file-chooser'
    ) {
      const repeat = checkpoints.some(
        checkpoint => checkpoint.kind === kind && checkpoint.name === argument,
      );
      const file = checkpointFile(kind, argument, repeat);
      let settle;
      if (kind === 'notifications') {
        const read = await driver.request('notifications', {});
        fs.writeFileSync(file, notificationsText(read.notifications));
        settle = read.settle;
      } else if (kind === 'file-chooser') {
        const read = await driver.request('fileChooser', {});
        fs.writeFileSync(file, fileChooserText(read.dialog));
        settle = read.settle;
      } else {
        ({settle} =
          kind === 'screenshot'
            ? await driver.request('screenshot', {file, area: 'window'})
            : await driver.request('tree', {format: 'text', file}));
      }
      errors.push(...settle.errors);
      if (!settle.settled && !moves) {
        throw new Error(
          `${argument}: the app did not settle, waiting for ${settle.pending.join(', ')}`,
        );
      }
      checkpoints.push({kind, name: argument, file, repeat});
    } else {
      throw new Error(`there is no step "${step}"`);
    }
  }
  await act();
  return {checkpoints, errors};
}
