/**
 * A session: a process of its own that holds a desktop and an app on it, so
 * commands, each a process of its own, as an agent runs them, drive the same
 * app. It listens on a Unix socket, and answers each request, one JSON line,
 * with one JSON line, once the app has settled after it.
 */

import type {ChildProcess} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import {text} from 'node:stream/consumers';

import {App, LogWatcher, drivenEnv, killApp, runApp, withoutCheckpointLines} from './app.ts';
import {type Weston, createDesktops} from './desktop.ts';
import {InputClient} from './input.ts';

/**
 * What a session runs: the app's executable and its arguments, the driver's
 * Weston module, the desktop's color scheme, and the Weston to run, if not the
 * system's.
 */
export type SessionOptions = {
  executable: string;
  args: string[];
  inputModule: string;
  colorScheme: 'light' | 'dark';
  weston?: Weston;
};

/** A request: a command and its arguments. `input` sends input commands (input.ts makes them). */
export type Request =
  | {command: 'input'; commands: string[]}
  | {command: 'screenshot'}
  | {command: 'tree'}
  | {command: 'logs'}
  | {command: 'stop'};

export type Reply = {ok: true; output: string} | {ok: false; error: string};

// The screen's size: a common desktop's, where a window at the host's default
// size, 800 by 600, shows whole, with room to grow.
const SCREEN = {width: 1920, height: 1080};
// How long the app may take to draw React's first views, as from a Metro
// that bundles it for the first time.
const START_TIMEOUT_MS = 120_000;
// How much of the log a failure shows.
const LOG_TAIL_LINES = 30;

/** The directory of the session, which holds its socket and what it saves. */
export function sessionDir(): string {
  return path.join(process.env.XDG_RUNTIME_DIR ?? os.tmpdir(), 'rngtk-driver');
}

const socketPath = () => path.join(sessionDir(), 'session.socket');

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Connects to the session's socket, or resolves to null if no session runs. */
async function connect(): Promise<net.Socket | null> {
  const socket = net.connect(socketPath());
  try {
    await once(socket, 'connect');
    return socket;
  } catch (error) {
    const {code} = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ECONNREFUSED') {
      return null;
    }
    throw error;
  }
}

/**
 * Sends a request to the session, and resolves to its reply, or to null if no
 * session runs.
 */
export async function sendRequest(request: Request): Promise<Reply | null> {
  const socket = await connect();
  if (socket == null) {
    return null;
  }
  socket.write(`${JSON.stringify(request)}\n`);
  const received = await text(socket);
  try {
    return JSON.parse(received) as Reply;
  } catch {
    throw new Error('the session ended without answering');
  }
}

/** Resolves to whether a session runs. */
export async function isSessionRunning(): Promise<boolean> {
  const socket = await connect().catch(() => null);
  socket?.destroy();
  return socket != null;
}

/**
 * Where the app's window is on the screen, as the module answers: the top
 * left corner of its window geometry, which its screenshots show.
 */
async function windowOrigin(input: InputClient): Promise<[x: number, y: number]> {
  const [x, y] = (await input.send('window')).split(' ').slice(1).map(Number);
  return [x, y];
}

/**
 * Input commands with their points in the window's coordinates, from its
 * top left corner at `origin`, moved to the screen's, which the module takes.
 */
function inWindow(commands: string[], [x, y]: [number, number]): string[] {
  return commands.map(command => {
    const point = /^(move|touch down|touch move) (-?\d+) (-?\d+)$/.exec(command);
    return point != null ? `${point[1]} ${x + Number(point[2])} ${y + Number(point[3])}` : command;
  });
}

/**
 * The user's data, cache and state directories, as the session has them, so
 * the app keeps what it stores where it does when it runs on its own: in
 * Flatpak, the development build's `~/.var/app/<id>.Devel`. Its home and its
 * configuration stay the desktop's, which hold its settings.
 */
function userDirectoriesEnv(): Record<string, string> {
  const home = os.homedir();
  return {
    XDG_DATA_HOME: process.env.XDG_DATA_HOME ?? path.join(home, '.local/share'),
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? path.join(home, '.cache'),
    XDG_STATE_HOME: process.env.XDG_STATE_HOME ?? path.join(home, '.local/state'),
  };
}

/** `reason` the app is not running, with the end of its log, `log`. */
function withLogTail(reason: string, log: string) {
  const tail = withoutCheckpointLines(log).trimEnd().split('\n').slice(-LOG_TAIL_LINES).join('\n');
  return tail !== '' ? `${reason}. Its log ends:\n${tail}` : reason;
}

/**
 * Runs a session: starts its desktop and its app, calls `onStarted` once the
 * app has drawn React's first views, or with why it did not, then answers
 * requests until one stops it, and calls `onStopped` once it has answered.
 */
export async function runSession(
  {executable, args, inputModule, colorScheme, weston}: SessionOptions,
  onStarted: (error: string | null) => void,
  onStopped: () => void,
): Promise<void> {
  const dir = sessionDir();
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  fs.rmSync(socketPath(), {force: true});
  // Where the host saves the accessibility tree.
  const treeCapture = path.join(dir, 'capture.txt');

  let desktops: Awaited<ReturnType<typeof createDesktops>>;
  try {
    // The desktop shell, where the window has its own size, which resizes.
    desktops = await createDesktops(1, {
      kiosk: false,
      windowed: true,
      screen: SCREEN,
      accessibility: true,
      inputModule,
      weston,
    });
  } catch (error) {
    onStarted(messageOf(error));
    return;
  }
  const [desktop] = desktops.desktops;
  const display = desktop.windowedDisplay;
  if (display == null) {
    onStarted('the desktop has no desktop shell');
    return;
  }
  const input = await InputClient.connect(display.inputSocket);
  // The pointer starts in the screen's corner, before the window shows.
  await input.send('move 0 0');

  const log = new LogWatcher();
  let child: ChildProcess | null = null;
  let app: App | null = null;
  // Why the app is no longer running, once it is not.
  let ended: string | null = null;
  const env = {
    ...desktop.env,
    ...userDirectoriesEnv(),
    ...desktop.settingsEnv({textScale: 1, colorScheme}),
    ...drivenEnv({tree: treeCapture, accessibilityBus: desktop.accessibilityBus}),
  };
  const started = Promise.withResolvers<void>();
  void runApp(
    executable,
    args,
    env,
    Infinity,
    spawned => {
      child = spawned;
      App.attach(spawned, input, log, {tree: treeCapture, timeoutMs: START_TIMEOUT_MS}).then(
        attached => {
          app = attached;
          started.resolve();
        },
        started.reject,
      );
    },
    data => log.append(data),
  ).then(result => {
    ended =
      result.error != null
        ? `the app did not run: ${result.error.message}`
        : `the app exited with ${result.status != null ? `status ${result.status}` : result.signal}`;
    started.reject(new Error(ended));
  });

  let stopping = false;
  const stop = async () => {
    stopping = true;
    if (child != null && ended == null) {
      killApp(child);
    }
    await input.releaseAll().catch(() => {});
    input.close();
    desktops.dispose();
    fs.rmSync(socketPath(), {force: true});
  };

  try {
    await started.promise;
  } catch (error) {
    await stop();
    onStarted(withLogTail(messageOf(error), log.text));
    return;
  }

  // Where the last `logs` left off: the first shows the app's start.
  let logsFrom = 0;
  let screenshots = 0;
  const handle = async (request: Request): Promise<string> => {
    switch (request.command) {
      case 'logs': {
        const output = withoutCheckpointLines(log.text.slice(logsFrom));
        logsFrom = log.text.length;
        return output;
      }
      case 'stop':
        return '';
    }
    if (ended != null || app == null) {
      throw new Error(withLogTail(ended ?? 'the app is not running', log.text));
    }
    switch (request.command) {
      case 'input':
        await input.perform(inWindow(request.commands, await windowOrigin(input)));
        await input.settle();
        return '';
      case 'screenshot': {
        const file = path.join(dir, `screenshot-${++screenshots}.png`);
        await app.checkpoint('screenshot', file);
        return file;
      }
      case 'tree': {
        const file = path.join(dir, 'tree.txt');
        await app.checkpoint('tree', file);
        return fs.readFileSync(file, 'utf8');
      }
    }
    throw new Error(`there is no command "${(request as {command: unknown}).command}"`);
  };

  // Answers a request, a JSON line, on `socket`, and stops the session after
  // `stop`.
  const answer = async (socket: net.Socket, line: string) => {
    if (stopping) {
      socket.end(JSON.stringify({ok: false, error: 'the session is stopping'} satisfies Reply));
      return;
    }
    let request: Request | null = null;
    let reply: Reply;
    try {
      request = JSON.parse(line) as Request;
      reply = {ok: true, output: await handle(request)};
    } catch (error) {
      reply = {ok: false, error: messageOf(error)};
    }
    if (request?.command === 'stop') {
      await stop();
      server.close();
      socket.end(JSON.stringify(reply), onStopped);
      return;
    }
    socket.end(JSON.stringify(reply));
  };

  // One request at a time, in the order they came, as input is.
  let queue = Promise.resolve();
  const server = net.createServer(async socket => {
    // A command that went before its answer, as when interrupted.
    socket.on('error', () => {});
    for await (const line of readline.createInterface({input: socket})) {
      queue = queue.then(() => answer(socket, line));
      break;
    }
  });
  server.listen(socketPath());
  await once(server, 'listening');
  onStarted(null);
}
