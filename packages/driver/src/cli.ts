/**
 * `drive-gtk`'s commands: runs an app on a headless desktop of its own and
 * drives it, a command at a time, as an agent developing it does: it looks at
 * the app, acts on it with a person's mouse, keyboard and finger, and looks
 * again. `start` starts a session (session.ts), which the other commands
 * drive, until `stop`. Each command returns once the app has settled.
 *
 * The driver's own command runs them as they are; the platform's CLI runs them
 * for an app (`react-native drive-gtk`), with how to start its session.
 */

import childProcess from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

import {Argument, Command, CommanderError, InvalidArgumentError, Option} from 'commander';

import type {Weston} from './desktop.ts';
import {
  chord,
  click,
  drag,
  keys,
  longPress,
  resize,
  rightClick,
  tap,
  text,
  wheel,
} from './input.ts';
import {
  type Request,
  type SessionOptions,
  isSessionRunning,
  runSession,
  sendRequest,
  sessionDir,
} from './session.ts';

/**
 * How `start` runs a session, which a caller, such as the platform's CLI,
 * gives: `name`, the command as its user types it; `launch`, what runs the
 * session's own process, a Node script and its arguments, as `flatpak build`
 * runs it in an app's SDK, sharing sessionDir() at the same path; `app`, the
 * app's command when `start` is given none; `inputModule` and
 * `accessibilityReader`, the driver's Weston module and accessibility reader;
 * `weston`, the Weston to run; and `prepare`, what to do once the
 * session's directory is new, before the session starts, such as start the
 * app's Metro.
 */
export type Context = {
  name?: string;
  launch?: (args: string[]) => string[];
  prepare?: (dir: string) => Promise<void>;
  app?: string[];
  inputModule?: string;
  accessibilityReader?: string;
  weston?: Weston;
};

// The driver's own command, which the session's process runs, beside this
// module, in the same language.
const DRIVE_GTK = path.join(
  import.meta.dirname,
  `bin/drive-gtk${path.extname(import.meta.filename)}`,
);
// The repository's build's Weston module and accessibility reader.
const REPOSITORY_INPUT_MODULE = path.resolve(
  import.meta.dirname,
  '../../../build/host/driver-input/rngtk-weston-input.so',
);
const REPOSITORY_ACCESSIBILITY_READER = path.resolve(
  import.meta.dirname,
  '../../../build/host/driver-accessibility/rngtk-accessibility-reader',
);
const LONG_PRESS_MS = 800;
// How long the session may take to start its desktop and its app, and how
// often `start` looks.
const START_TIMEOUT_MS = 180_000;
const POLL_MS = 100;
// What the session writes once its app has drawn, or with why it did not.
const STARTED_FILE = 'started.json';

/** A command's whole number. */
function integer(value: string): number {
  const number = Number(value);
  if (!Number.isInteger(number)) {
    throw new InvalidArgumentError('It is no whole number.');
  }
  return number;
}

/** Prints a command's output, as a line. */
function print(output: string) {
  if (output !== '') {
    process.stdout.write(output.endsWith('\n') ? output : `${output}\n`);
  }
}

/**
 * Starts a session, unless one runs, with the app's `command`, and returns
 * once its app has drawn.
 */
async function start(
  command: string[],
  options: {colorScheme: 'light' | 'dark'; inputModule?: string; accessibilityReader?: string},
  context: Context,
  name: string,
) {
  if (command.length === 0) {
    throw new Error(`start needs the app's executable, after --: ${name} start -- EXECUTABLE`);
  }
  if (await isSessionRunning()) {
    throw new Error(`a session is running already: ${name} stop ends it`);
  }
  const [executable, ...args] = command;
  const sessionOptions: SessionOptions = {
    executable: executable.includes('/') ? path.resolve(executable) : executable,
    args,
    inputModule:
      context.inputModule ?? path.resolve(options.inputModule ?? REPOSITORY_INPUT_MODULE),
    accessibilityReader:
      context.accessibilityReader ??
      path.resolve(options.accessibilityReader ?? REPOSITORY_ACCESSIBILITY_READER),
    colorScheme: options.colorScheme,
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
    await pause(POLL_MS);
  }
  const {error} = JSON.parse(fs.readFileSync(startedFile, 'utf8')) as {error: string | null};
  if (error != null) {
    throw new Error(error);
  }
  session.unref();
}

/**
 * The session's own process, which `start` starts with its options: it says
 * in sessionDir() once its app has drawn, or why it did not, and ends then if
 * it did not, or once stopped.
 */
function serve(options: string) {
  const started = path.join(sessionDir(), STARTED_FILE);
  const say = (error: string | null) => {
    // Written whole, then renamed, so `start` never reads half of it.
    fs.writeFileSync(`${started}.part`, JSON.stringify({error}));
    fs.renameSync(`${started}.part`, started);
  };
  runSession(
    JSON.parse(options) as SessionOptions,
    error => {
      say(error);
      if (error != null) {
        process.exit(1);
      }
    },
    () => process.exit(0),
  ).catch((error: Error) => {
    say(error.stack ?? error.message);
    process.exit(1);
  });
}

/**
 * The commands, which write what goes wrong, with the usage, to `writeErr`
 * rather than exit.
 */
function commands(context: Context, name: string, writeErr: (text: string) => void): Command {
  // Sends a request to the session, and resolves to its output.
  const send = async (request: Request) => {
    const reply = await sendRequest(request);
    if (reply == null) {
      throw new Error(`no session runs: ${name} start runs one`);
    }
    if (!reply.ok) {
      throw new Error(reply.error);
    }
    return reply.output;
  };
  const input = (commands: string[]) => send({command: 'input', commands}).then(print);
  const point = (command: Command) =>
    command
      .argument('<x>', "the window's x coordinate", integer)
      .argument('<y>', "the window's y coordinate", integer);

  const program = new Command(name)
    .description(
      'Runs an app on a headless desktop of its own, and drives it a command at a time, ' +
        'with real input. Each command returns once the app has settled.',
    )
    .addHelpText(
      'after',
      "\nCoordinates are the window's, as its screenshots show it, in pixels from its top left " +
        'corner, above any title bar; a dialog shows over the window, in the same coordinates.',
    )
    .helpCommand(true)
    .showHelpAfterError()
    .exitOverride()
    .configureOutput({writeErr, outputError: writeErr});

  const startCommand = program
    .command('start')
    .description(
      'Runs the app, a development build, in a window on a 1920 by 1080 headless desktop, and ' +
        'returns once it has drawn',
    )
    .usage(context.app != null ? '[options]' : '[options] -- EXECUTABLE [ARGUMENT...]')
    .addOption(
      new Option('--color-scheme <scheme>', "the desktop's color scheme")
        .choices(['light', 'dark'])
        .default('light'),
    )
    .argument('[app...]', "the app's executable and its arguments")
    .action((app: string[], options) =>
      start(app.length > 0 ? app : (context.app ?? []), options, context, name),
    );
  if (context.inputModule == null) {
    startCommand.option('--input-module <file>', "the driver's Weston module");
  }
  if (context.accessibilityReader == null) {
    startCommand.option('--accessibility-reader <file>', "the driver's accessibility reader");
  }
  program
    .command('screenshot')
    .description('Saves what the window shows, and prints the file')
    .argument('[file]', 'where to save it')
    .action(async (file?: string) => {
      const saved = await send({command: 'screenshot'});
      // The session saves in its directory, which a sandboxed one shares.
      if (file == null) {
        print(saved);
        return;
      }
      fs.copyFileSync(saved, path.resolve(file));
      print(path.resolve(file));
    });
  program
    .command('tree')
    .description('Prints the accessibility tree, as assistive technologies read it')
    .action(() => send({command: 'tree'}).then(print));
  point(program.command('click'))
    .description('Clicks with the primary button')
    .action((x: number, y: number) => input(click(x, y)));
  point(program.command('right-click'))
    .description('Clicks with the secondary button')
    .action((x: number, y: number) => input(rightClick(x, y)));
  point(program.command('hover'))
    .description('Moves the pointer there')
    .action((x: number, y: number) => input([`move ${x} ${y}`]));
  program
    .command('drag')
    .description('Presses at one point, moves to the other, and releases')
    .argument('<x1>', 'where it presses', integer)
    .argument('<y1>', '', integer)
    .argument('<x2>', 'where it releases', integer)
    .argument('<y2>', '', integer)
    .action((x1: number, y1: number, x2: number, y2: number) => input(drag([x1, y1], [x2, y2])));
  point(program.command('scroll'))
    .description('Turns the wheel over a point')
    .addArgument(new Argument('<direction>').choices(['up', 'down']))
    .argument('[steps]', 'how many steps', integer, 1)
    .action((x: number, y: number, direction: 'up' | 'down', steps: number) =>
      input(wheel(x, y, direction === 'down' ? steps : -steps)),
    );
  point(program.command('tap'))
    .description('Taps a finger there')
    .action((x: number, y: number) => input(tap(x, y)));
  point(program.command('long-press'))
    .description('Holds a finger there')
    .argument('[ms]', 'for how many milliseconds', integer, LONG_PRESS_MS)
    .action((x: number, y: number, ms: number) => input(longPress(x, y, ms)));
  program
    .command('type')
    .description('Types the text on a US keyboard, Return for a newline')
    .argument('<text>', 'the text, in quotes')
    .action((value: string) => input(text(value)));
  program
    .command('key')
    .description(
      'Presses keys, with modifiers held: Tab, Return, Escape, Control+a, Shift+Tab, Alt+F4',
    )
    .argument('<keys...>', 'KEY[+KEY...]')
    .action((combinations: string[]) =>
      input(
        combinations.flatMap(combination => {
          const names = combination.split('+');
          const key = names.pop() ?? '';
          // The modifiers held from the first, and released in reverse.
          return names.reduceRight((held, modifier) => {
            const [press, release] = chord(modifier);
            return [press, ...held, release];
          }, keys(key));
        }),
      ),
    );
  program
    .command('resize')
    .description(
      'Resizes the window, its title bar included, as dragging its edge does, down to its ' +
        'minimum size',
    )
    .argument('<width>', 'its width', integer)
    .argument('<height>', 'its height', integer)
    .action((width: number, height: number) => input(resize(width, height)));
  program
    .command('logs')
    .description('Prints what the app logged since the last logs')
    .action(() => send({command: 'logs'}).then(print));
  program
    .command('stop')
    .description('Closes the app and its desktop')
    .action(() => send({command: 'stop'}).then(print));
  return program;
}

/**
 * Runs a command, `argv`, printing what it gives. Rejects with why it failed,
 * and the command's usage if it was given wrong.
 */
export async function run(argv: string[], context: Context = {}): Promise<void> {
  if (argv[0] === '__session') {
    serve(argv[1]);
    return;
  }
  let errors = '';
  const program = commands(context, context.name ?? 'drive-gtk', text => {
    errors += text;
  });
  if (argv.length === 0) {
    program.outputHelp();
    return;
  }
  try {
    await program.parseAsync(argv, {from: 'user'});
  } catch (error) {
    if (!(error instanceof CommanderError)) {
      throw error;
    }
    // Help, which it asked for.
    if (error.exitCode === 0) {
      return;
    }
    throw new Error(errors.replace(/^error: /, '').trimEnd());
  }
}
