#!/usr/bin/env node
/**
 * `drive-gtk`: runs an app on a headless desktop of its own and drives it, a
 * command at a time, as an agent developing it does: it looks at the app,
 * acts on it with a person's mouse, keyboard and finger, and looks again.
 * `start` starts a session (session.js), which the other commands drive,
 * until `stop`. Each command returns once the app has settled.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {chord, click, drag, keys, longPress, rightClick, tap, text, wheel} = require('../src/input');
const {isSessionRunning, runSession, sendRequest, sessionDir} = require('../src/session');

const USAGE = `Usage: drive-gtk <command> [arguments]

  start [--color-scheme=dark] [--input-module=FILE] -- EXECUTABLE [ARGUMENT...]
                            Runs the app, a development build, on an 800 by 600 headless
                            desktop, and returns once it has drawn
  screenshot [FILE]         Saves what the window shows, and prints the file
  tree                      Prints the accessibility tree, as assistive technologies read it
  click X Y                 Clicks with the primary button
  right-click X Y           Clicks with the secondary button
  hover X Y                 Moves the pointer there
  drag X1 Y1 X2 Y2          Presses at one point, moves to the other, and releases
  scroll X Y STEPS          Turns the wheel over a point, down for positive steps
  tap X Y                   Taps a finger there
  long-press X Y [MS]       Holds a finger there, 800 milliseconds unless MS says
  type TEXT                 Types the text on a US keyboard, Return for a newline
  key KEY[+KEY...]...       Presses keys, with modifiers held: Tab, Return, Escape,
                            Control+a, Shift+Tab, Alt+F4
  logs                      Prints what the app logged since the last logs
  stop                      Closes the app and its desktop

Coordinates are the window's, in pixels from its top left corner.
--input-module is the driver's Weston module, by default the repository's build's.`;

// The repository's build's Weston module.
const DEFAULT_INPUT_MODULE = path.resolve(
  __dirname,
  '../../../build/host/driver-input/rngtk-weston-input.so',
);
const LONG_PRESS_MS = 800;

/**
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

/**
 * The numbers of a command's arguments, which must be `count`, or `count`
 * plus `optional`.
 *
 * @param {string[]} args
 * @param {number} count
 * @param {number} [optional]
 * @returns {number[]}
 */
function numbers(args, count, optional = 0) {
  if (args.length < count || args.length > count + optional) {
    fail(`expected ${count}${optional > 0 ? ` to ${count + optional}` : ''} numbers\n\n${USAGE}`);
  }
  return args.map(arg => {
    const value = Number(arg);
    if (!Number.isInteger(value)) {
      fail(`${arg} is no whole number`);
    }
    return value;
  });
}

/**
 * The input commands a command's name and arguments make, or null for a
 * command that sends none.
 *
 * @param {string} command
 * @param {string[]} args
 * @returns {string[] | null}
 */
function inputCommands(command, args) {
  switch (command) {
    case 'click': {
      const [x, y] = numbers(args, 2);
      return click(x, y);
    }
    case 'right-click': {
      const [x, y] = numbers(args, 2);
      return rightClick(x, y);
    }
    case 'hover': {
      const [x, y] = numbers(args, 2);
      return [`move ${x} ${y}`];
    }
    case 'drag': {
      const [x1, y1, x2, y2] = numbers(args, 4);
      return drag([x1, y1], [x2, y2]);
    }
    case 'scroll': {
      const [x, y, steps] = numbers(args, 3);
      return wheel(x, y, steps);
    }
    case 'tap': {
      const [x, y] = numbers(args, 2);
      return tap(x, y);
    }
    case 'long-press': {
      const [x, y, ms = LONG_PRESS_MS] = numbers(args, 2, 1);
      return longPress(x, y, ms);
    }
    case 'type':
      if (args.length !== 1) {
        fail(`type takes the text as one argument, in quotes\n\n${USAGE}`);
      }
      return text(args[0]);
    case 'key':
      if (args.length === 0) {
        fail(`key takes keys to press\n\n${USAGE}`);
      }
      return args.flatMap(combination => {
        const names = combination.split('+');
        const key = names.pop() ?? '';
        // The modifiers held from the first, and released in reverse.
        return names.reduceRight((held, modifier) => {
          const [press, release] = chord(modifier);
          return [press, ...held, release];
        }, keys(key));
      });
    default:
      return null;
  }
}

/** Starts a session, unless one runs, and returns once its app has drawn. */
async function start(/** @type {string[]} */ args) {
  const separator = args.indexOf('--');
  const options = separator >= 0 ? args.slice(0, separator) : args;
  const command = separator >= 0 ? args.slice(separator + 1) : [];
  if (command.length === 0) {
    fail(`start needs the app's executable, after --\n\n${USAGE}`);
  }
  let colorScheme = 'light';
  let inputModule = DEFAULT_INPUT_MODULE;
  for (const option of options) {
    const [name, value] = option.split('=', 2);
    if (name === '--color-scheme' && (value === 'light' || value === 'dark')) {
      colorScheme = value;
    } else if (name === '--input-module' && value) {
      inputModule = path.resolve(value);
    } else {
      fail(`unknown option ${option}\n\n${USAGE}`);
    }
  }
  if (await isSessionRunning()) {
    fail('a session is running already: drive-gtk stop ends it');
  }
  const executable = command[0].includes('/') ? path.resolve(command[0]) : command[0];
  // What the last session saved goes.
  fs.rmSync(sessionDir(), {recursive: true, force: true});
  fs.mkdirSync(sessionDir(), {recursive: true, mode: 0o700});
  const log = fs.openSync(path.join(sessionDir(), 'session.log'), 'w');
  const session = childProcess.spawn(process.execPath, [__filename, '__session'], {
    detached: true,
    stdio: ['ignore', log, log, 'ipc'],
  });
  session.send({executable, args: command.slice(1), inputModule, colorScheme});
  const error = await new Promise(resolve => {
    session.once('message', (/** @type {{error: string | null}} */ message) =>
      resolve(message.error),
    );
    session.once('exit', () =>
      resolve(`the session ended; see ${path.join(sessionDir(), 'session.log')}`),
    );
  });
  if (error != null) {
    fail(error);
  }
  session.disconnect();
  session.unref();
}

/** The session's own process, which `start` starts. */
function serve() {
  process.once('message', options => {
    runSession(
      /** @type {import('../src/session').SessionOptions} */ (options),
      error => {
        // A session whose app did not start ends once it has said why.
        process.send?.({error}, () => error != null && process.exit(1));
      },
      () => process.exit(0),
    ).catch((/** @type {Error} */ error) => {
      process.send?.({error: error.stack ?? error.message});
      process.exit(1);
    });
  });
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '__session') {
    serve();
    return;
  }
  if (command == null || command === '--help' || command === 'help') {
    console.log(USAGE);
    return;
  }
  if (command === 'start') {
    await start(args);
    return;
  }
  /** @type {import('../src/session').Request} */
  let request;
  const commands = inputCommands(command, args);
  if (commands != null) {
    request = {command: 'input', commands};
  } else if (command === 'screenshot' && args.length <= 1) {
    request = {command, file: args[0] != null ? path.resolve(args[0]) : undefined};
  } else if (
    (command === 'tree' || command === 'logs' || command === 'stop') &&
    args.length === 0
  ) {
    request = {command};
  } else {
    fail(`unknown command or arguments: ${[command, ...args].join(' ')}\n\n${USAGE}`);
  }
  const reply = await sendRequest(request);
  if (reply == null) {
    fail('no session runs: drive-gtk start runs one');
  } else if (!reply.ok) {
    fail(reply.error);
  } else if (reply.output !== '') {
    process.stdout.write(reply.output.endsWith('\n') ? reply.output : `${reply.output}\n`);
  }
}

main().catch((/** @type {Error} */ error) => fail(error.message));
