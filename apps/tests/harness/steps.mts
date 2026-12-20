// Runs a scenario's steps (scenario.mts) on its app, through the automation tool,
// once the app runs. As a person looks before each gesture, a click, a drag,
// a scroll, a tap, a swipe, keys or a notification's press, the app settles first, so a click lands
// on what the last one showed; the actions a device sends, a move, a press
// or a release of a button, a key or a finger, and waits, go as they come,
// for what acts while the app moves on purpose. The checkpoints are taken
// once the app has settled.

import fs from 'node:fs';

import {
  desktopText,
  type Action,
  type Automation,
  type WindowId,
} from '@react-native-gtk/automation';
import {sendMetroMessage} from './metro.mts';
import type {Step} from './scenario.mts';

// How long the app may take to log what `until` waits for.
const UNTIL_TIMEOUT_MS = 30_000;
// How long the app may take to copy what `clipboard` checks, and how often
// it is read meanwhile.
const CLIPBOARD_TIMEOUT_MS = 5_000;
const CLIPBOARD_INTERVAL_MS = 100;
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
  kind: 'screenshot' | 'tree' | 'desktop';
  name: string;
  file: string;
  // Whether an earlier checkpoint of the scenario has the name.
  repeat: boolean;
};

// The extension of a checkpoint's file, and of its reference.
export function checkpointExtension(kind: Checkpoint['kind']): string {
  return kind === 'screenshot' ? 'png' : kind === 'tree' ? 'txt' : `${kind}.txt`;
}

// Runs `steps` on the app `automation` runs. Each checkpoint is saved to
// `checkpointFile(kind, name, repeat)`, once the app has settled, which it
// must, unless it `moves` without end, as a spinner turns. Resolves to the
// checkpoints, and the errors the app logged while they were taken, or
// rejects with why a step failed.
export async function runSteps(
  automation: Automation,
  steps: Step[],
  moves: boolean,
  checkpointFile: (kind: Checkpoint['kind'], name: string, repeat: boolean) => string,
): Promise<{checkpoints: Checkpoint[]; errors: string[]}> {
  const checkpoints: Checkpoint[] = [];
  const errors: string[] = [];
  let actions: Action[] = [];
  let untilFrom = 0;
  // The window the actions and screenshots go to, or the main window.
  let window: WindowId | undefined;
  // Sends the actions in a row, once a step that isn't one comes.
  const act = async () => {
    if (actions.length > 0) {
      await automation.request('act', {actions, window});
      actions = [];
    }
  };
  for (const step of steps) {
    if (typeof step !== 'string') {
      if (GESTURES.has(step.type)) {
        await act();
        errors.push(...(await automation.request('settle', {})).errors);
      }
      actions.push(step);
      continue;
    }
    await act();
    const kind = step.split(' ', 1)[0];
    const argument = step.slice(kind.length + 1);
    if (kind === 'window') {
      window = argument === 'main' ? undefined : (argument as WindowId);
    } else if (kind === 'until') {
      ({end: untilFrom} = await automation.request('waitLog', {
        text: argument,
        from: untilFrom,
        timeoutMs: UNTIL_TIMEOUT_MS,
      }));
    } else if (kind === 'metro') {
      await sendMetroMessage(argument);
    } else if (kind === 'cursor') {
      const {name, settle} = await automation.request('cursor', {});
      errors.push(...settle.errors);
      if (name !== argument) {
        throw new Error(
          `the cursor under the pointer is ${name == null ? "over none of the app's surfaces" : `"${name}"`}, not "${argument}"`,
        );
      }
    } else if (kind === 'clipboard') {
      await checkClipboard(automation, argument, errors);
    } else if (kind === 'screenshot' || kind === 'tree' || kind === 'desktop') {
      const repeat = checkpoints.some(
        checkpoint => checkpoint.kind === kind && checkpoint.name === argument,
      );
      const file = checkpointFile(kind, argument, repeat);
      let settle;
      if (kind === 'desktop') {
        const {settle: read, ...shown} = await automation.request('desktop', {});
        fs.writeFileSync(file, desktopText(shown));
        settle = read;
      } else if (kind === 'screenshot') {
        const {png, settle: taken} = await automation.request('screenshot', {
          area: 'window',
          window,
        });
        fs.writeFileSync(file, Buffer.from(png, 'base64'));
        settle = taken;
      } else {
        const {text, settle: read} = await automation.request('tree', {format: 'text'});
        fs.writeFileSync(file, text ?? '');
        settle = read;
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

// Waits until the app has copied `text`, as another app pastes it, reading
// the clipboard once the app has settled, and again until it holds the text,
// as an app may copy once a reply comes.
async function checkClipboard(automation: Automation, text: string, errors: string[]) {
  const end = Date.now() + CLIPBOARD_TIMEOUT_MS;
  for (;;) {
    const clipboard = await automation.request('clipboard', {});
    errors.push(...clipboard.settle.errors);
    if (clipboard.copiedBy === 'app' && clipboard.text === text) {
      return;
    }
    if (Date.now() >= end) {
      const held =
        clipboard.copiedBy == null
          ? 'nothing'
          : clipboard.copiedBy === 'automation'
            ? `what the copy action copied, ${JSON.stringify(clipboard.text)}`
            : clipboard.text == null
              ? `what the app copied, as ${clipboard.types.join(', ')}, which is no text`
              : `${JSON.stringify(clipboard.text)}, which the app copied`;
      throw new Error(`the clipboard holds ${held}, not ${JSON.stringify(text)}`);
    }
    await new Promise(resolve => setTimeout(resolve, CLIPBOARD_INTERVAL_MS));
  }
}
