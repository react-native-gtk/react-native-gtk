/**
 * `drive-gtk`'s commands: runs an app on a headless desktop of its own and
 * drives it, a command at a time, as an agent developing it does: it looks at
 * the app, acts on it with a person's mouse, keyboard and finger, and looks
 * again. `start` starts a session, the automation tool serving on a socket
 * (session.ts), which the other commands drive, until `stop`. Each command
 * returns once the app has settled, and says what errors the app logged.
 *
 * The automation tool's own command runs them as they are; the platform's CLI runs them
 * for an app (`react-native drive-gtk`), with how to start its session.
 */

import childProcess from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

import {Argument, Command, CommanderError, InvalidArgumentError, Option} from 'commander';

import type {
  Action,
  Launched,
  Mark,
  MemoryWarningLevel,
  Settlement,
  WindowId,
} from '../protocol.ts';
import {desktopText} from './desktop.ts';
import {automationExecutable} from './executable.ts';
import {Automation, AutomationError} from './client.ts';
import {projectSession, recordingsDir, runningSessions, sessionDir, socketPath} from './session.ts';

/**
 * How `start` runs a session, which a caller, such as the platform's CLI,
 * gives: `name`, the command as its user types it; `automation`, the automation tool's
 * executable; `launch`, what runs the automation tool's command, as `flatpak build`
 * runs it in an app's SDK, sharing the session's directory and its
 * recordings' (recordingsDir) at the same paths;
 * `app`, the app's command when `start` is given none; and `prepare`, what to
 * do once the session's directory is new, before the session starts, such as
 * start the app's Metro; and `root`, the project whose session the commands
 * drive unless they name one (projectSession), the working directory unless
 * it gives another.
 */
export type Context = {
  name?: string;
  root?: string;
  automation?: string;
  launch?: (command: string[]) => string[];
  prepare?: (dir: string) => Promise<void>;
  app?: string[];
};

// The screen's size: a common desktop's, where a window at the host's default
// size shows whole, with room to grow.
const SCREEN = {width: 1920, height: 1080};
const LONG_PRESS_MS = 800;
// How long the app may take to draw React's first views, as from a Metro
// that bundles it for the first time.
const LAUNCH_TIMEOUT_MS = 120_000;
// How much of the log a failure shows.
const LOG_TAIL_LINES = 30;
// The variables of the session's environment the app runs with: where it
// finds programs and libraries, and the user's data, cache and state
// directories, so it keeps what it stores where it does when it runs on its
// own: in Flatpak, the development build's `~/.var/app/<id>.Devel`. Its home
// and its configuration are the desktop's, which hold its settings.
const INHERITED = ['PATH', 'LD_LIBRARY_PATH', 'XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME'];
// The recording that runs, in the session's directory: the video the session
// writes, and where `stop-recording` moves it.
const RECORDING = 'recording.json';
const VIDEO_EXTENSIONS = ['.mp4', '.webm'];
// In the session's directory: the app `start` launched, whose marks `marks`
// prints, from when it started, and where the next `marks` starts.
const LAUNCHED = 'launched.json';
const MARKS_FROM = 'marks-from';
// How many marks `marks` prints unless told otherwise: the latest, as many
// as a few dozen frames take, which an agent reads whole.
const MARKS_LIMIT = 300;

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

/** Says the errors the app logged, as a settling reply gives them. */
function reportErrors({errors}: Settlement) {
  if (errors.length > 0) {
    process.stderr.write(`The app logged errors:\n${errors.map(line => `  ${line}\n`).join('')}`);
  }
}

/** The session's environment, with the user's directories where GLib finds them. */
function sessionEnv(): NodeJS.ProcessEnv {
  const home = os.homedir();
  return {
    ...process.env,
    XDG_DATA_HOME: process.env.XDG_DATA_HOME ?? path.join(home, '.local/share'),
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? path.join(home, '.cache'),
    XDG_STATE_HOME: process.env.XDG_STATE_HOME ?? path.join(home, '.local/state'),
  };
}

/**
 * Starts the session `session`, unless it runs, with the app's `command`, and
 * returns once its app has drawn. `named` says whether the command named it,
 * rather than drive the project's.
 */
async function start(
  command: string[],
  options: {colorScheme: 'light' | 'dark'; idleTimeout: number; scale: string; profile?: boolean},
  context: Context,
  session: string,
  named: boolean,
  name: string,
) {
  if (command.length === 0) {
    throw new Error(`start needs the app's executable, after --: ${name} start -- EXECUTABLE`);
  }
  const dir = sessionDir(session);
  const socket = socketPath(dir);
  const running = await Automation.connect(socket);
  if (running != null) {
    running.close();
    throw new Error(
      named
        ? `the session "${session}" is running already: ${name} --session=${session} stop ends it`
        : `this project's session, "${session}", is running already, perhaps another agent's: ` +
            `${name} stop ends it, and ${name} --session=<name> start starts one beside it`,
    );
  }
  const automation = context.automation ?? automationExecutable();
  const [executable, ...args] = command;

  // What the last session saved goes.
  const recordings = recordingsDir(session);
  for (const each of [dir, recordings]) {
    fs.rmSync(each, {recursive: true, force: true});
    fs.mkdirSync(each, {recursive: true, mode: 0o700});
  }
  await context.prepare?.(dir);
  const logFile = path.join(dir, 'session.log');
  const log = fs.openSync(logFile, 'w');
  const launch = context.launch ?? (automationCommand => automationCommand);
  const [program, ...programArgs] = launch([
    automation,
    'serve',
    `--socket=${socket}`,
    `--idle-timeout=${options.idleTimeout}`,
  ]);
  // Its standard output says once it listens, and nothing else; what the
  // command that runs it writes there goes to the log.
  const child = childProcess.spawn(program, programArgs, {
    detached: true,
    env: sessionEnv(),
    stdio: ['ignore', 'pipe', log],
  });
  // Piped, as stdio says.
  const output = child.stdout!;
  const listening = await new Promise<boolean>(resolve => {
    const lines = readline.createInterface({input: output});
    lines.on('line', line => {
      if (line === 'listening') {
        resolve(true);
        lines.close();
        output.destroy();
      } else {
        fs.writeSync(log, `${line}\n`);
      }
    });
    lines.once('close', () => resolve(false));
    child.once('error', () => resolve(false));
  });
  fs.closeSync(log);
  const connection = listening ? await Automation.connect(socket) : null;
  if (connection == null) {
    const output = fs.readFileSync(logFile, 'utf8').trimEnd();
    throw new Error(`the session ended${output !== '' ? `:\n${output}` : ''}`);
  }
  try {
    const launched = await connection.request('launch', {
      argv: [executable.includes('/') ? path.resolve(executable) : executable, ...args],
      env: {},
      inherit: INHERITED,
      window: 'windowed',
      output: {...SCREEN, scale: Number(options.scale)},
      settings: {colorScheme: options.colorScheme},
      accessibility: true,
      profile: options.profile === true,
      timeoutMs: LAUNCH_TIMEOUT_MS,
    });
    fs.writeFileSync(path.join(dir, LAUNCHED), JSON.stringify(launched));
  } catch (error) {
    await connection.request('shutdown', {}).catch(() => {});
    connection.close();
    throw error;
  }
  connection.close();
  child.unref();
}

/**
 * Runs `use` on a connection to the session `session`, and says, if the app
 * has stopped, why, with the end of its log.
 */
async function withSession<T>(
  session: string,
  named: boolean,
  name: string,
  use: (connection: Automation) => Promise<T>,
): Promise<T> {
  const connection = await Automation.connect(socketPath(sessionDir(session)));
  if (connection == null) {
    throw new Error(
      `no session "${session}" runs: ${name}${named ? ` --session=${session}` : ''} start runs one`,
    );
  }
  try {
    return await use(connection);
  } catch (error) {
    if (error instanceof AutomationError && error.code === 'not-running') {
      const {text} = await connection.request('logs', {from: 0}).catch(() => ({text: ''}));
      const tail = text.trimEnd().split('\n').slice(-LOG_TAIL_LINES).join('\n');
      throw new Error(`the app is not running${tail !== '' ? `. Its log ends:\n${tail}` : ''}`);
    }
    throw error;
  } finally {
    connection.close();
  }
}

/**
 * Ends the session's recording, once its video is encoded, moves the video
 * where `record` was to save it, and prints where it is.
 */
async function stopRecording(connection: Automation, session: string) {
  // The recording ends, whether or not its video is saved.
  const pending = path.join(sessionDir(session), RECORDING);
  const destination = fs.existsSync(pending)
    ? (JSON.parse(fs.readFileSync(pending, 'utf8')) as {destination: string}).destination
    : undefined;
  fs.rmSync(pending, {force: true});
  const {file} = await connection.request('stopRecording', {});
  if (destination != null) {
    moveFile(file, destination);
  }
  print(destination ?? file);
}

/** Moves a file, from one file system to another if it must. */
function moveFile(from: string, to: string) {
  if (from === to) {
    return;
  }
  try {
    fs.renameSync(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw error;
    }
    fs.copyFileSync(from, to);
    fs.rmSync(from);
  }
}

/**
 * A mark, as `marks` prints it: when it was, from the app's start, and for
 * how long, in milliseconds, its group and name, and what it says.
 */
function markText(mark: Mark, spawnedUs: number): string {
  const ms = (us: number) => (us / 1000).toFixed(3);
  const at = ms(mark.atUs - spawnedUs).padStart(10);
  const duration = ms(mark.durationUs).padStart(9);
  const message = mark.message !== '' ? `  ${mark.message}` : '';
  return `${at} ms ${duration} ms  ${mark.group} ${mark.name}${message}`;
}

/**
 * The commands, which write what goes wrong, with the usage, to `writeErr`
 * rather than exit.
 */
function commands(context: Context, name: string, writeErr: (text: string) => void): Command {
  const program = new Command(name)
    .description(
      'Runs an app on a headless desktop of its own, and drives it a command at a time, ' +
        'with real input. Each command returns once the app has settled, and says what ' +
        'errors the app logged.',
    )
    .addHelpText(
      'after',
      "\nCoordinates are the window's, as its screenshots show it, in pixels from its top left " +
        'corner, above any title bar, which a screen at scale 2 gives screenshots twice; a ' +
        'dialog shows over the window, in the same coordinates. ' +
        'Keys are named as their keysyms are: Return, Tab, Escape, space, BackSpace, a.',
    )
    .option(
      '--session <name>',
      "which session, to drive several apps of one project at once, the project's by default",
    )
    .option(
      '--window <id>',
      "which window the input and screenshots go to, as windows prints it, w2: the app's main " +
        'window by default',
      (id: string) => {
        if (!/^w[0-9]+$/.test(id)) {
          throw new InvalidArgumentError('Not a window, as windows prints it: w2.');
        }
        return id as WindowId;
      },
    )
    .helpCommand(true)
    .showHelpAfterError()
    .exitOverride()
    .configureOutput({writeErr, outputError: writeErr});
  // The session the command names, or the project's.
  const named = () => program.opts<{session?: string}>().session != null;
  const session = () =>
    program.opts<{session?: string}>().session ?? projectSession(context.root ?? process.cwd());
  const use = <T>(run: (connection: Automation) => Promise<T>) =>
    withSession(session(), named(), name, run);
  const window = () => program.opts<{window?: WindowId}>().window;
  // Sends the actions, then waits for the app to settle.
  const act = (...actions: Action[]) =>
    use(async connection => {
      await connection.request('act', {actions, window: window()});
      reportErrors(await connection.request('settle', {}));
    });
  const point = (command: Command) =>
    command
      .argument('<x>', "the window's x coordinate", integer)
      .argument('<y>', "the window's y coordinate", integer);

  program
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
    .addOption(
      new Option(
        '--idle-timeout <minutes>',
        'how long the session runs without a command before it stops',
      )
        .argParser(integer)
        .default(60),
    )
    .addOption(
      new Option(
        '--scale <scale>',
        "the screen's scale: 2, a high-density screen's, gives recordings for people " +
          'twice the pixels, and screenshots too',
      )
        .choices(['1', '2'])
        .default('1'),
    )
    .option(
      '--profile',
      "collects the marks GTK makes in the app, as sysprof does, which marks prints: GLib's " +
        'marks then cost the app a little time',
    )
    .argument('[app...]', "the app's executable and its arguments")
    .action((app: string[], options) =>
      start(app.length > 0 ? app : (context.app ?? []), options, context, session(), named(), name),
    );
  program
    .command('screenshot')
    .description('Saves what the window shows, with what shows over it, and prints the file')
    .argument('[file]', 'where to save it')
    .action((file?: string) =>
      use(async connection => {
        const {png, settle} = await connection.request('screenshot', {
          area: 'window',
          window: window(),
        });
        reportErrors(settle);
        let saved;
        if (file == null) {
          const dir = sessionDir(session());
          const count = fs.readdirSync(dir).filter(each => each.startsWith('screenshot-')).length;
          saved = path.join(dir, `screenshot-${count + 1}.png`);
        } else {
          saved = path.resolve(file);
        }
        fs.writeFileSync(saved, Buffer.from(png, 'base64'));
        print(saved);
      }),
    );
  program
    .command('record')
    .description(
      'Records a video of what the window shows, with what shows over it, until ' +
        'stop-recording: from each command until the app has settled after it, and, between ' +
        'commands, only a moment of the wait',
    )
    .argument('[file]', 'where to save it: an .mp4 file (AV1), or a .webm file (VP9)')
    .option('--real-time', 'keeps the waits between commands, as they happened')
    .action((file: string | undefined, options: {realTime?: boolean}) =>
      use(async connection => {
        const destination = file != null ? path.resolve(file) : undefined;
        const extension = destination != null ? path.extname(destination) : '.mp4';
        if (!VIDEO_EXTENSIONS.includes(extension)) {
          throw new Error(`a recording is saved as an .mp4 or a .webm file, not as ${file}`);
        }
        // The session writes it where its sandbox can.
        const dir = recordingsDir(session());
        const count = fs.readdirSync(dir).filter(each => each.startsWith('recording-')).length;
        const recorded = path.join(dir, `recording-${count + 1}${extension}`);
        reportErrors(
          await connection.request('record', {
            area: 'window',
            window: window(),
            file: recorded,
            idle: options.realTime === true ? 'keep' : 'trim',
          }),
        );
        fs.writeFileSync(
          path.join(sessionDir(session()), RECORDING),
          JSON.stringify({destination: destination ?? recorded}),
        );
      }),
    );
  program
    .command('stop-recording')
    .description('Ends the recording, and prints its video once it is encoded')
    .action(() => use(connection => stopRecording(connection, session())));
  program
    .command('tree')
    .description('Prints the accessibility tree, as assistive technologies read it')
    .option('--json', "as data, with each object's ref")
    .action((options: {json?: boolean}) =>
      use(async connection => {
        const reply = await connection.request('tree', {format: options.json ? 'json' : 'text'});
        reportErrors(reply.settle);
        print(options.json ? JSON.stringify(reply.json, null, 2) : (reply.text ?? ''));
      }),
    );
  program
    .command('windows')
    .description("Prints the app's windows: their ids, titles, places and sizes")
    .action(() =>
      use(async connection => {
        const {windows, settle} = await connection.request('windows', {});
        reportErrors(settle);
        print(
          windows
            .map(
              ({id, title, geometry: {x, y, width, height}, active}) =>
                `${id} ${JSON.stringify(title ?? '')} ${width}x${height} at ${x},${y}${active ? ' active' : ''}`,
            )
            .join('\n'),
        );
      }),
    );
  program
    .command('desktop')
    .description(
      'Prints what the app shows on the desktop: its notifications, with their ids, ' +
        'priorities, buttons and actions, and the file dialog it opened',
    )
    .action(() =>
      use(async connection => {
        const {settle, ...shown} = await connection.request('desktop', {});
        reportErrors(settle);
        print(desktopText(shown) || 'The app shows nothing on the desktop.');
      }),
    );
  program
    .command('press-notification')
    .description(
      'Presses a notification the app shows, as a person does on the desktop: the ' +
        'notification itself, or its button with the label',
    )
    .argument('<id>', "the notification's id, as desktop prints it")
    .argument('[button]', "the button's label, in quotes")
    .action((id: string, button?: string) =>
      act({type: 'notification', id, ...(button != null ? {button} : {})}),
    );
  program
    .command('open')
    .description(
      'Opens files and URLs with the running app, as a person does from another app; ' +
        'the app needs an application ID',
    )
    .argument('<uris...>', "URIs, or absolute paths or paths in the app's home, as ~/notes.txt")
    .action((uris: string[]) => act({type: 'open', uris}));
  program
    .command('activate')
    .description(
      'Activates one of the running app\'s actions, as GNOME Shell\'s "New Window" ' +
        'activates new-window; the app needs an application ID',
    )
    .argument('<action>', 'its name, without app.')
    .action((action: string) => act({type: 'activate', action}));
  program
    .command('choose-files')
    .description(
      'Chooses files in the file dialog the app opened, and presses its button, as a person does',
    )
    .argument('<paths...>', "absolute paths, or paths in the app's home, as ~/notes.txt")
    .action((paths: string[]) => act({type: 'chooseFiles', paths}));
  program
    .command('cancel-file-chooser')
    .description('Cancels the file dialog the app opened')
    .action(() => act({type: 'cancelFileChooser'}));
  program
    .command('low-memory-warning')
    .description('Warns the app that memory is low, as the system does when it runs short')
    .addArgument(
      new Argument('[level]', 'how low memory is')
        .choices(['low', 'medium', 'critical'])
        .default('low'),
    )
    .action((level: MemoryWarningLevel) => act({type: 'lowMemoryWarning', level}));
  program
    .command('copy')
    .description('Copies text to the clipboard, as a person does in another app')
    .argument('<text>', 'what to copy')
    .action((text: string) => act({type: 'copy', text}));
  program
    .command('clipboard')
    .description(
      'Prints the text the app copied, exactly, as another app pastes it; or says the ' +
        'clipboard holds nothing, or the types of what the app copied that is no text',
    )
    .action(() =>
      use(async connection => {
        const {copiedBy, types, text, settle} = await connection.request('clipboard', {});
        reportErrors(settle);
        if (copiedBy == null) {
          print('The clipboard holds nothing.');
        } else if (copiedBy === 'automation') {
          process.stderr.write('(The clipboard holds what copy copied, not the app.)\n');
          process.stdout.write(text ?? '');
        } else if (text == null) {
          print(`The app copied no text, as: ${types.join(', ')}`);
        } else {
          process.stdout.write(text);
        }
      }),
    );
  point(program.command('click'))
    .description('Clicks with the primary button')
    .action((x: number, y: number) => act({type: 'click', x, y}));
  point(program.command('double-click'))
    .description('Clicks twice with the primary button')
    .action((x: number, y: number) => act({type: 'click', x, y, count: 2}));
  point(program.command('right-click'))
    .description('Clicks with the secondary button')
    .action((x: number, y: number) => act({type: 'click', x, y, button: 'right'}));
  point(program.command('hover'))
    .description('Moves the pointer there')
    .action((x: number, y: number) => act({type: 'move', x, y}));
  program
    .command('drag')
    .description('Presses at one point, moves to the other, and releases')
    .argument('<x1>', 'where it presses', integer)
    .argument('<y1>', '', integer)
    .argument('<x2>', 'where it releases', integer)
    .argument('<y2>', '', integer)
    .action((x1: number, y1: number, x2: number, y2: number) =>
      act({type: 'drag', from: {x: x1, y: y1}, to: {x: x2, y: y2}}),
    );
  point(program.command('scroll'))
    .description('Turns the wheel over a point')
    .addArgument(new Argument('<direction>').choices(['up', 'down', 'left', 'right']))
    .argument('[steps]', 'how many clicks', integer, 1)
    .action((x: number, y: number, direction: string, steps: number) =>
      act({
        type: 'scroll',
        x,
        y,
        ...(direction === 'up' || direction === 'down'
          ? {dy: direction === 'down' ? steps : -steps}
          : {dx: direction === 'right' ? steps : -steps}),
      }),
    );
  point(program.command('tap'))
    .description('Taps a finger there')
    .action((x: number, y: number) => act({type: 'tap', x, y}));
  point(program.command('long-press'))
    .description('Holds a finger there')
    .argument('[ms]', 'for how many milliseconds', integer, LONG_PRESS_MS)
    .action((x: number, y: number, ms: number) =>
      act({type: 'touchDown', finger: 0, x, y}, {type: 'wait', ms}, {type: 'touchUp', finger: 0}),
    );
  program
    .command('type')
    .description("Types the text with the keyboard's keys, Return for a newline")
    .argument('<text>', 'the text, in quotes')
    .action((text: string) => act({type: 'text', text}));
  program
    .command('key')
    .description(
      'Presses keys, with modifiers held: Tab, Return, Escape, Control+a, Shift+Tab, Alt+F4',
    )
    .argument('<keys...>', 'KEY[+KEY...]')
    .action((combinations: string[]) => act({type: 'keys', combinations}));
  program
    .command('resize')
    .description(
      'Resizes the window, its title bar included, as dragging its edge does, down to its ' +
        'minimum size',
    )
    .argument('<width>', 'its width', integer)
    .argument('<height>', 'its height', integer)
    .action((width: number, height: number) => act({type: 'resize', width, height}));
  program
    .command('logs')
    .description('Prints what the app logged since the last logs')
    .action(() =>
      use(async connection => {
        const fromFile = path.join(sessionDir(session()), 'logs-from');
        const from = fs.existsSync(fromFile) ? Number(fs.readFileSync(fromFile, 'utf8')) : 0;
        const {text, start, end} = await connection.request('logs', {from});
        if (start > from) {
          process.stderr.write(`(What the app logged before byte ${start} has gone.)\n`);
        }
        fs.writeFileSync(fromFile, String(end));
        print(text);
      }),
    );
  program
    .command('marks')
    .description(
      'Prints the marks GTK made in the app since the last marks, with the session started ' +
        "with --profile: each from the app's start, and for how long, in milliseconds. " +
        'Frameclock cycle is a frame, Presented window when the desktop showed it, Event an ' +
        'input event the app handled; the others time what the app did to start and draw. ' +
        'Frame times are those of a headless desktop with a software renderer, to compare ' +
        "with each other rather than with a screen's",
    )
    .option('--all', "with GLib's marks too: each source its main loop dispatched")
    .addOption(
      new Option('--limit <count>', 'how many to print at most: the latest')
        .argParser(integer)
        .default(MARKS_LIMIT),
    )
    .action((options: {all?: boolean; limit: number}) =>
      use(async connection => {
        const dir = sessionDir(session());
        const fromFile = path.join(dir, MARKS_FROM);
        const from = fs.existsSync(fromFile) ? Number(fs.readFileSync(fromFile, 'utf8')) : 0;
        const read = await connection.request('marks', {from}).catch((error: unknown) => {
          if (error instanceof AutomationError && error.code === 'profiler') {
            throw new Error(
              `the session was started without --profile: ${name} stop ends it, and ` +
                `${name} start --profile starts one that collects the app's marks`,
            );
          }
          throw error;
        });
        if (read.start > from) {
          process.stderr.write('(The oldest marks have gone, as the session keeps the last.)\n');
        }
        fs.writeFileSync(fromFile, String(read.end));
        const {pid, spawnedUs} = JSON.parse(
          fs.readFileSync(path.join(dir, LAUNCHED), 'utf8'),
        ) as Launched;
        // The app's own, rather than those of what it started.
        const marks = read.marks.filter(
          mark => mark.pid === pid && (options.all === true || mark.group === 'GTK'),
        );
        const left = Math.max(marks.length - Math.max(options.limit, 0), 0);
        if (left > 0) {
          process.stderr.write(
            `(${left} earlier marks left out: --limit=${marks.length} prints them all.)\n`,
          );
        }
        print(
          marks
            .slice(left)
            .map(mark => markText(mark, spawnedUs))
            .join('\n'),
        );
      }),
    );
  program
    .command('stop')
    .description(
      'Closes the app, as a person closes its windows, and its desktop, after saving the ' +
        'recording that runs',
    )
    .action(async () => {
      const connection = await Automation.connect(socketPath(sessionDir(session())));
      if (connection == null) {
        throw new Error(`no session "${session()}" runs`);
      }
      // The recording that runs, which would go with the session.
      if (fs.existsSync(path.join(sessionDir(session()), RECORDING))) {
        await stopRecording(connection, session()).catch((error: Error) =>
          process.stderr.write(`The recording could not be saved: ${error.message}\n`),
        );
      }
      await connection.request('close', {timeoutMs: 5000}).catch(() => {});
      await connection.request('shutdown', {});
      connection.close();
    });
  program
    .command('sessions')
    .description('Prints the sessions that run')
    .action(async () => print((await runningSessions()).join('\n')));
  return program;
}

/**
 * Runs a command, `argv`, printing what it gives. Rejects with why it failed,
 * and the command's usage if it was given wrong.
 */
export async function run(argv: string[], context: Context = {}): Promise<void> {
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
