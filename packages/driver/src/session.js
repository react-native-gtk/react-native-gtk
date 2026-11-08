/**
 * A session: a process of its own that holds a desktop and an app on it, so
 * commands, each a process of its own, as an agent runs them, drive the same
 * app. It listens on a Unix socket, and answers each request, one JSON line,
 * with one JSON line, once the app has settled after it.
 */

'use strict';

const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const {App, LogWatcher, captureEnv, killApp, runApp, withoutCheckpointLines} = require('./app');
const {createDesktops} = require('./desktop');
const {InputClient} = require('./input');

/**
 * What a session runs: the app's executable and its arguments, the driver's
 * Weston module, the desktop's color scheme, and the Weston to run, if not the
 * system's.
 *
 * @typedef {{
 *   executable: string,
 *   args: string[],
 *   inputModule: string,
 *   colorScheme: 'light' | 'dark',
 *   weston?: import('./desktop').Weston,
 * }} SessionOptions
 */

/**
 * A request: a command and its arguments. `input` sends input commands
 * (input.js makes them).
 *
 * @typedef {(
 *   | {command: 'input', commands: string[]}
 *   | {command: 'screenshot'}
 *   | {command: 'tree'}
 *   | {command: 'logs'}
 *   | {command: 'stop'}
 * )} Request
 */

/** @typedef {{ok: true, output: string} | {ok: false, error: string}} Reply */

// How long the app may take to draw React's first views, as from a Metro
// that bundles it for the first time.
const START_TIMEOUT_MS = 120_000;
// How much of the log a failure shows.
const LOG_TAIL_LINES = 30;

/** The directory of the session, which holds its socket and what it saves. */
function sessionDir() {
  return path.join(process.env.XDG_RUNTIME_DIR ?? os.tmpdir(), 'rngtk-driver');
}

const socketPath = () => path.join(sessionDir(), 'session.socket');

/**
 * Sends a request to the session, and resolves to its reply, or to null if no
 * session runs.
 *
 * @param {Request} request
 * @returns {Promise<Reply | null>}
 */
function sendRequest(request) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(socketPath());
    let received = '';
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.write(`${JSON.stringify(request)}\n`));
    socket.on('data', data => {
      received += data;
    });
    socket.on('end', () => {
      try {
        resolve(JSON.parse(received));
      } catch {
        reject(new Error('the session ended without answering'));
      }
    });
    socket.on('error', (/** @type {NodeJS.ErrnoException} */ error) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED') {
        resolve(null);
      } else {
        reject(error);
      }
    });
  });
}

/** Resolves to whether a session runs. */
function isSessionRunning() {
  return new Promise(resolve => {
    const socket = net.connect(socketPath());
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

/**
 * `reason` the app is not running, with the end of its log, `log`.
 *
 * @param {string} reason
 * @param {string} log
 */
function withLogTail(reason, log) {
  const tail = withoutCheckpointLines(log).trimEnd().split('\n').slice(-LOG_TAIL_LINES).join('\n');
  return tail !== '' ? `${reason}. Its log ends:\n${tail}` : reason;
}

/**
 * Runs a session: starts its desktop and its app, calls `onStarted` once the
 * app has drawn React's first views, or with why it did not, then answers
 * requests until one stops it, and calls `onStopped` once it has answered.
 *
 * @param {SessionOptions} options
 * @param {(error: string | null) => void} onStarted
 * @param {() => void} onStopped
 */
async function runSession(
  {executable, args, inputModule, colorScheme, weston},
  onStarted,
  onStopped,
) {
  const dir = sessionDir();
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  fs.rmSync(socketPath(), {force: true});
  const captures = {screenshot: path.join(dir, 'capture.png'), tree: path.join(dir, 'capture.txt')};

  /** @type {Awaited<ReturnType<typeof createDesktops>>} */
  let desktops;
  try {
    desktops = await createDesktops(1, {
      windowed: false,
      accessibility: true,
      inputModule,
      weston,
    });
  } catch (error) {
    onStarted(/** @type {Error} */ (error).message);
    return;
  }
  const [desktop] = desktops.desktops;
  const input = await InputClient.connect(desktop.display.inputSocket);
  // The pointer starts in the screen's corner, before the window shows.
  await input.send('move 0 0');

  const log = new LogWatcher();
  /** @type {import('node:child_process').ChildProcess | null} */
  let child = null;
  /** @type {App | null} */
  let app = null;
  // Why the app is no longer running, once it is not.
  /** @type {string | null} */
  let ended = null;
  const env = {
    ...desktop.env,
    ...desktop.settingsEnv({textScale: 1, colorScheme}),
    ...captureEnv({...captures, accessibilityBus: desktop.accessibilityBus}),
  };
  const started = new Promise((resolve, reject) => {
    void runApp(
      executable,
      args,
      env,
      Infinity,
      spawned => {
        child = spawned;
        App.attach(spawned, input, log, START_TIMEOUT_MS).then(attached => {
          app = attached;
          resolve(null);
        }, reject);
      },
      data => log.append(data),
    ).then(result => {
      ended =
        result.error != null
          ? `the app did not run: ${result.error.message}`
          : `the app exited with ${result.status != null ? `status ${result.status}` : result.signal}`;
      reject(new Error(ended));
    });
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
    await started;
  } catch (error) {
    await stop();
    onStarted(withLogTail(/** @type {Error} */ (error).message, log.text));
    return;
  }

  // Where the last `logs` left off: the first shows the app's start.
  let logsFrom = 0;
  let screenshots = 0;
  /**
   * @param {Request} request
   * @returns {Promise<string>}
   */
  const handle = async request => {
    if (request.command === 'logs') {
      const output = withoutCheckpointLines(log.text.slice(logsFrom));
      logsFrom = log.text.length;
      return output;
    }
    if (request.command === 'stop') {
      return '';
    }
    if (ended != null || app == null) {
      throw new Error(withLogTail(ended ?? 'the app is not running', log.text));
    }
    if (request.command === 'input') {
      await input.perform(request.commands);
      await input.settle();
      return '';
    }
    if (request.command === 'screenshot') {
      await app.checkpoint('screenshot');
      const file = path.join(dir, `screenshot-${++screenshots}.png`);
      fs.copyFileSync(captures.screenshot, file);
      return file;
    }
    if (request.command === 'tree') {
      await app.checkpoint('tree');
      return fs.readFileSync(captures.tree, 'utf8');
    }
    throw new Error(`there is no command "${/** @type {any} */ (request).command}"`);
  };

  // One request at a time, in the order they came, as input is.
  let queue = Promise.resolve();
  const server = net.createServer(socket => {
    let received = '';
    socket.setEncoding('utf8');
    // A command that went before its answer, as when interrupted.
    socket.on('error', () => {});
    socket.on('data', data => {
      received += data;
      const newline = received.indexOf('\n');
      if (newline < 0) {
        return;
      }
      /** @type {Request} */
      const request = JSON.parse(received.slice(0, newline));
      queue = queue.then(async () => {
        if (stopping) {
          socket.end(JSON.stringify({ok: false, error: 'the session is stopping'}));
          return;
        }
        /** @type {Reply} */
        let reply;
        try {
          reply = {ok: true, output: await handle(request)};
        } catch (error) {
          reply = {ok: false, error: /** @type {Error} */ (error).message};
        }
        if (request.command === 'stop') {
          await stop();
          server.close();
          socket.end(JSON.stringify(reply), onStopped);
          return;
        }
        socket.end(JSON.stringify(reply));
      });
    });
  });
  await new Promise(resolve => server.listen(socketPath(), () => resolve(null)));
  onStarted(null);
}

module.exports = {isSessionRunning, runSession, sendRequest, sessionDir};
