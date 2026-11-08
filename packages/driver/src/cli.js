/**
 * `drive-gtk`'s commands: runs an app on a headless desktop of its own and
 * drives it, a command at a time, as an agent developing it does: it looks at
 * the app, acts on it with a person's mouse, keyboard and finger, and looks
 * again. `start` starts a session (session.js), which the other commands
 * drive, until `stop`. Each command returns once the app has settled.
 *
 * The driver's own command runs them as they are; the platform's CLI runs them
 * for an app (`react-native drive-gtk`), with how to start its session.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {chord, click, drag, keys, longPress, rightClick, tap, text, wheel} = require('./input');
const {isSessionRunning, runSession, sendRequest, sessionDir} = require('./session');

/**
 * How `start` runs a session, which a caller, such as the platform's CLI,
 * gives: `name`, the command as its user types it; `launch`, what runs the
 * session's own process, a Node script and its arguments, as `flatpak build`
 * runs it in an app's SDK, sharing sessionDir() at the same path; `app`, the
 * app's command when `start` is given none; `inputModule`, the driver's Weston
 * module; `weston`, the Weston to run; and `prepare`, what to do once the
 * session's directory is new, before the session starts, such as start the
 * app's Metro.
 *
 * @typedef {{
 *   name?: string,
 *   launch?: (args: string[]) => string[],
 *   prepare?: (dir: string) => Promise<void>,
 *   app?: string[],
 *   inputModule?: string,
 *   weston?: import('./desktop').Weston,
 * }} Context
 */

// The driver's own command, which the session's process runs.
const DRIVE_GTK = path.join(__dirname, '../bin/drive-gtk.js');
// The repository's build's Weston module.
const REPOSITORY_INPUT_MODULE = path.resolve(
  __dirname,
  '../../../build/host/driver-input/rngtk-weston-input.so',
);
const LONG_PRESS_MS = 800;

/** A command given wrong, which the usage follows. */
class UsageError extends Error {}
// How long the session may take to start its desktop and its app.
const START_TIMEOUT_MS = 180_000;
// What the session writes once its app has drawn, or with why it did not.
const STARTED_FILE = 'started.json';

/** @param {string} name */
const usage = name => `Usage: ${name} <command> [arguments]

  start [--color-scheme=dark] [-- EXECUTABLE [ARGUMENT...]]
                            Runs the app, a development build, on an 800 by 600 headless
                            desktop, and returns once it has drawn
  screenshot [FILE]         Saves what the window shows, and prints the file
  tree                      Prints the accessibility tree, as assistive technologies read it
  click X Y                 Clicks with the primary button
  right-click X Y           Clicks with the secondary button
  hover X Y                 Moves the pointer there
  drag X1 Y1 X2 Y2          Presses at one point, moves to the other, and releases
  scroll X Y up|down [STEPS]
                            Turns the wheel over a point, a step unless STEPS says
  tap X Y                   Taps a finger there
  long-press X Y [MS]       Holds a finger there, ${LONG_PRESS_MS} milliseconds unless MS says
  type TEXT                 Types the text on a US keyboard, Return for a newline
  key KEY[+KEY...]...       Presses keys, with modifiers held: Tab, Return, Escape,
                            Control+a, Shift+Tab, Alt+F4
  logs                      Prints what the app logged since the last logs
  stop                      Closes the app and its desktop

Coordinates are the window's, in pixels from its top left corner.`;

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
    throw new UsageError(
      `expected ${count}${optional > 0 ? ` to ${count + optional}` : ''} numbers`,
    );
  }
  return args.map(arg => {
    const value = Number(arg);
    if (!Number.isInteger(value)) {
      throw new UsageError(`${arg} is no whole number`);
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
      const direction = args[2];
      if (direction !== 'up' && direction !== 'down') {
        throw new UsageError('scroll takes a point, then up or down');
      }
      const [x, y, steps = 1] = numbers([...args.slice(0, 2), ...args.slice(3)], 2, 1);
      return wheel(x, y, direction === 'down' ? steps : -steps);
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
        throw new UsageError('type takes the text as one argument, in quotes');
      }
      return text(args[0]);
    case 'key':
      if (args.length === 0) {
        throw new UsageError('key takes keys to press');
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

/**
 * Starts a session, unless one runs, and returns once its app has drawn.
 *
 * @param {string[]} args
 * @param {Context} context
 * @param {string} name
 */
async function start(args, context, name) {
  const separator = args.indexOf('--');
  const options = separator >= 0 ? args.slice(0, separator) : args;
  const command = separator >= 0 ? args.slice(separator + 1) : (context.app ?? []);
  if (command.length === 0) {
    throw new UsageError("start needs the app's executable, after --");
  }
  /** @type {'light' | 'dark'} */
  let colorScheme = 'light';
  let inputModule = context.inputModule ?? REPOSITORY_INPUT_MODULE;
  for (const option of options) {
    const [optionName, value] = option.split('=', 2);
    if (optionName === '--color-scheme' && (value === 'light' || value === 'dark')) {
      colorScheme = value;
    } else if (optionName === '--input-module' && value && context.inputModule == null) {
      inputModule = path.resolve(value);
    } else {
      throw new UsageError(`unknown option ${option}`);
    }
  }
  if (await isSessionRunning()) {
    throw new Error(`a session is running already: ${name} stop ends it`);
  }
  const executable = command[0].includes('/') ? path.resolve(command[0]) : command[0];
  /** @type {import('./session').SessionOptions} */
  const sessionOptions = {
    executable,
    args: command.slice(1),
    inputModule,
    colorScheme,
    weston: context.weston,
  };

  // What the last session saved goes.
  const dir = sessionDir();
  fs.rmSync(dir, {recursive: true, force: true});
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  await context.prepare?.(dir);
  const logFile = path.join(dir, 'session.log');
  const log = fs.openSync(logFile, 'w');
  const launch = context.launch ?? (sessionArgs => [process.execPath, ...sessionArgs]);
  const [program, ...programArgs] = launch([
    DRIVE_GTK,
    '__session',
    JSON.stringify(sessionOptions),
  ]);
  const session = childProcess.spawn(program, programArgs, {
    detached: true,
    stdio: ['ignore', log, log],
  });
  fs.closeSync(log);
  let exited = false;
  session.once('exit', () => {
    exited = true;
  });
  session.once('error', () => {
    exited = true;
  });
  const startedFile = path.join(dir, STARTED_FILE);
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!fs.existsSync(startedFile)) {
    if (exited || Date.now() > deadline) {
      session.kill();
      const output = fs.readFileSync(logFile, 'utf8').trimEnd();
      throw new Error(
        `the session ${exited ? 'ended' : 'did not start'}${output !== '' ? `:\n${output}` : ''}`,
      );
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  /** @type {{error: string | null}} */
  const {error} = JSON.parse(fs.readFileSync(startedFile, 'utf8'));
  if (error != null) {
    throw new Error(error);
  }
  session.unref();
}

/**
 * The session's own process, which `start` starts with its options: it says
 * in sessionDir() once its app has drawn, or why it did not, and ends then if
 * it did not, or once stopped.
 *
 * @param {string} options
 */
function serve(options) {
  const started = path.join(sessionDir(), STARTED_FILE);
  /** @param {string | null} error */
  const say = error => {
    // Written whole, then renamed, so `start` never reads half of it.
    fs.writeFileSync(`${started}.part`, JSON.stringify({error}));
    fs.renameSync(`${started}.part`, started);
  };
  runSession(
    JSON.parse(options),
    error => {
      say(error);
      if (error != null) {
        process.exit(1);
      }
    },
    () => process.exit(0),
  ).catch((/** @type {Error} */ error) => {
    say(error.stack ?? error.message);
    process.exit(1);
  });
}

/**
 * Runs a command, `argv`, printing what it gives. Rejects with why it failed.
 *
 * @param {string[]} argv
 * @param {Context} [context]
 */
async function run(argv, context = {}) {
  const name = context.name ?? 'drive-gtk';
  const [command, ...args] = argv;
  if (command === '__session') {
    serve(args[0]);
    return;
  }
  if (command == null || command === '--help' || command === 'help') {
    console.log(usage(name));
    return;
  }
  try {
    if (command === 'start') {
      await start(args, context, name);
      return;
    }
    /** @type {import('./session').Request} */
    let request;
    const commands = inputCommands(command, args);
    if (commands != null) {
      request = {command: 'input', commands};
    } else if (
      (command === 'screenshot' && args.length <= 1) ||
      ((command === 'tree' || command === 'logs' || command === 'stop') && args.length === 0)
    ) {
      request = {command};
    } else {
      throw new UsageError(`unknown command or arguments: ${argv.join(' ')}`);
    }
    const reply = await sendRequest(request);
    if (reply == null) {
      throw new Error(`no session runs: ${name} start runs one`);
    }
    if (!reply.ok) {
      throw new Error(reply.error);
    }
    let output = reply.output;
    // The session saves in its directory, which a sandboxed one shares.
    if (command === 'screenshot' && args[0] != null) {
      output = path.resolve(args[0]);
      fs.copyFileSync(reply.output, output);
    }
    if (output !== '') {
      process.stdout.write(output.endsWith('\n') ? output : `${output}\n`);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      throw new Error(`${error.message}\n\n${usage(name)}`);
    }
    throw error;
  }
}

module.exports = {run};
