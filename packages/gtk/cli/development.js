/**
 * What running a development build takes, which `run-gtk` and `drive-gtk`
 * share: building it in Flatpak's GNOME SDK, the sandbox it runs in, and Metro,
 * which it loads the app from. Without Flatpak, system.js builds it.
 */

'use strict';

const childProcess = require('node:child_process');
const dns = require('node:dns/promises');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const {fail} = require('./fail');
const {developmentDir, runLocked} = require('./flatpak/build');
const {finishArgs} = require('./flatpak/manifest');
const {metroConfigArgs, metroConfigPort} = require('./metroConfig');
const {
  BUILDER,
  CMAKE_ARGS,
  RUNTIME_VERSION,
  SDK_REFS,
  flatpakCommand,
  installRefs,
  sdkArgs,
  shellQuote,
} = require('./flatpak/sdk');
const {prebuiltHostDir} = require('./prebuilt');

// The platform's CMake project for apps, which builds the app, as the app's
// node_modules has it: a path that stays the same as the platform upgrades,
// so the build's CMake cache does too.
const APP_PROJECT = 'node_modules/@react-native-gtk/gtk/host/app';
const DEVELOPMENT_SUFFIX = '.Devel';
// The session's variables a development build gets: its display, and its locale.
const SESSION_VARIABLE = /^(WAYLAND_DISPLAY|LANG|LANGUAGE|LC_\w+)$/;
// How long what serves a port may take to say whether it is Metro.
const STATUS_TIMEOUT_MS = 2000;

// Whether anything listens on `port`, where Metro could not, as
// `react-native start` tells.
function isPortTaken(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (/** @type {NodeJS.ErrnoException} */ error) =>
      error.code === 'EADDRINUSE' ? resolve(true) : reject(error),
    );
    server.listen({host: 'localhost', port}, () => server.close(() => resolve(false)));
  });
}

// What serves `port`: nothing (null), or the directory of the project Metro
// there runs in, or an empty string for anything else.
async function portUser(port) {
  if (!(await isPortTaken(port))) {
    return null;
  }
  // At each of localhost's addresses, as Metro listens on one of them, and
  // fetch, given localhost, may try another alone.
  for (const {address, family} of await dns.lookup('localhost', {all: true})) {
    try {
      const response = await fetch(
        `http://${family === 6 ? `[${address}]` : address}:${port}/status`,
        {signal: AbortSignal.timeout(STATUS_TIMEOUT_MS)},
      );
      return (await response.text()) === 'packager-status:running'
        ? (response.headers.get('X-React-Native-Project-Root') ?? '')
        : '';
    } catch {}
  }
  return '';
}

/** @param {string} user What serves a port, as portUser says. */
function describePortUser(user) {
  return user === '' ? 'something other than Metro' : `Metro for ${user}`;
}

// Whether Metro on the port serves this app, as the app would otherwise show
// another's.
function isThisProject(project, root) {
  try {
    return fs.realpathSync(project) === fs.realpathSync(root);
  } catch {
    return false;
  }
}

/**
 * The port the app in `root` loads from Metro on: `port`, if the command was
 * given one, or else the first from the one its Metro config gives that is
 * free or serves this app's Metro, as React Native's CLI looks for one, though
 * without asking. `running` is whether this app's Metro serves there already.
 *
 * @param {string} root
 * @param {number} [port]
 */
async function findMetroPort(root, port) {
  return port != null
    ? metroPortFrom(root, port, {fixed: true})
    : metroPortFrom(root, await metroConfigPort(root), {fixed: false});
}

/**
 * The first port from `first` that is free or serves this app's Metro, or
 * `first` alone if `fixed`.
 *
 * @param {string} root
 * @param {number} first
 * @param {{fixed: boolean}} options
 * @returns {Promise<{port: number, running: boolean}>}
 */
async function metroPortFrom(root, first, {fixed}) {
  /** @type {string | null} */
  let firstUser = null;
  for (let port = first; port <= 65535; port++) {
    const user = await portUser(port);
    if (user == null || isThisProject(user, root)) {
      if (firstUser != null) {
        console.log(`Port ${first} is taken by ${describePortUser(firstUser)}: using ${port}.`);
      }
      return {port, running: user != null};
    }
    if (fixed) {
      fail(`Port ${port} is taken by ${describePortUser(user)}: stop it, or give another --port.`);
    }
    firstUser ??= user;
  }
  fail(`No port from ${first} up is free for Metro.`);
}

/**
 * The port a command's `--port` gives.
 *
 * @param {string} value
 */
function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    fail(`--port is a port from 1 to 65535, not ${value}.`);
  }
  return port;
}

// Whether the Metro this command started serves this app on `port`, rather
// than having stopped, as it does when something else serves there.
async function waitForMetro(metro, port, root) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (metro.exitCode != null || metro.signalCode != null) {
      return false;
    }
    const user = await portUser(port);
    if (user != null && isThisProject(user, root)) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * Starts Metro for the app in `root` on `port`, as findMetroPort chose it:
 * resolves to its process, once it serves.
 *
 * @param {string} root
 * @param {number} port
 * @param {{reporter?: string, detached?: boolean, stdio: import('node:child_process').StdioOptions}} options
 *   `reporter`, a log reporter of Metro's; `detached`, for a Metro that
 *   outlives this command.
 * @returns {Promise<import('node:child_process').ChildProcess>}
 */
async function startMetro(root, port, {reporter, detached = false, stdio}) {
  const metro = childProcess.spawn(
    'npx',
    [
      '--no-install',
      'react-native',
      'start',
      '--no-interactive',
      '--port',
      String(port),
      ...(await metroConfigArgs(root)),
      ...(reporter != null ? ['--custom-log-reporter-path', reporter] : []),
    ],
    {cwd: root, detached, stdio},
  );
  if (!(await waitForMetro(metro, port, root))) {
    if (detached && metro.pid != null) {
      try {
        // Its group, as npx starts Metro in a process of its own.
        process.kill(-metro.pid, 'SIGTERM');
      } catch {}
    } else {
      metro.kill();
    }
    fail(`Metro did not start on port ${port}.`);
  }
  return metro;
}

/**
 * Builds the app for development in the SDK. Returns how to run it: Flatpak's
 * command, the directory `flatpak build` runs in, the app's executable, and
 * its development build's application ID.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {ReturnType<typeof import('./config').appProject>} project
 */
async function buildDevelopment(ctx, project) {
  const root = ctx.root;
  const flatpak = flatpakCommand();
  if (!installRefs(flatpak, [...SDK_REFS, BUILDER])) {
    fail('Installing them failed: see above.');
  }
  const id = `${project.applicationId}${DEVELOPMENT_SUFFIX}`;
  const {dir: sdkDir, changed} = await developmentDir(ctx, id);
  const prebuilt = prebuiltHostDir(root);
  const inSdk = sdkArgs(sdkDir, root, buildOptions(prebuilt));
  // By runtime, as what it compiled was for that runtime's libraries.
  const buildDir = path.join(root, `build/gnome-${RUNTIME_VERSION}`);
  const buildNinja = path.join(buildDir, 'build.ninja');
  // So that a build stopped from here on still configures the app next time.
  if (changed) {
    fs.rmSync(buildNinja, {force: true});
  }
  const steps = [];
  if (!fs.existsSync(buildNinja)) {
    if (prebuilt == null) {
      console.log('Compiling the host once, as there is no prebuilt one here.');
    }
    steps.push([
      'cmake',
      '-S',
      APP_PROJECT,
      '-B',
      buildDir,
      `-DRNGTK_APP_DIR=${root}`,
      ...CMAKE_ARGS,
      '-DCMAKE_BUILD_TYPE=Debug',
      `-DRNGTK_APPLICATION_ID_SUFFIX=${DEVELOPMENT_SUFFIX}`,
      // The app's prebuilt host, if it has one, which the build follows as it
      // comes or goes.
      '-DRNGTK_FIND_PREBUILT=ON',
    ]);
  }
  steps.push(['cmake', '--build', buildDir]);
  // As one command, so that one lock holds for them all.
  const script = steps.map(step => step.map(shellQuote).join(' ')).join(' && ');
  if (!(await runLocked(flatpak, project, [...inSdk, 'sh', '-c', script], root))) {
    fail('Building the app failed: see above.');
  }
  return {flatpak, sdkDir, executable: path.join(buildDir, 'bin', project.name), id};
}

/**
 * The `flatpak build` options the development build compiles with: the
 * network, without a prebuilt host, as compiling the host downloads the
 * sources of React Native's C++ dependencies.
 *
 * @param {string | null} prebuilt The prebuilt host's directory, if there is one.
 * @returns {string[]}
 */
function buildOptions(prebuilt) {
  return prebuilt == null ? ['--share=network'] : [];
}

/**
 * The `flatpak build` options a development build runs with: the sandbox it
 * ships in, with the network too for Metro, and `extra`.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {ReturnType<typeof import('./config').appProject>} project
 * @param {string} id The development build's application ID.
 * @param {string[]} [extra]
 */
function developmentSandbox(ctx, project, id, extra = []) {
  const developerEnv = Object.entries(process.env)
    .filter(([name]) => name.startsWith('RNGTK_'))
    .map(([name, value]) => `--env=${name}=${value}`);
  return [
    ...finishArgs(project, ctx.dependencies),
    '--share=network',
    `--own-name=${id}`,
    '--talk-name=org.freedesktop.portal.*',
    // `flatpak build` has no filtered accessibility bus, as `flatpak run` has.
    '--talk-name=org.a11y.Bus',
    '--filesystem=xdg-run/at-spi',
    // ~/.var/app/<id>, with the XDG base directories in it, as `flatpak run`
    // gives the installed app its own, so what it stores lasts between runs.
    '--with-appdir',
    ...developerEnv,
    ...extra,
  ];
}

/**
 * The `flatpak build` options that give a development build what it needs of
 * the person's session, as `flatpak run` gives the installed app: `flatpak
 * build` runs a command with an environment of its own, in English, without
 * the session's variables. The app needs `WAYLAND_DISPLAY`, as Flatpak shares
 * the display's socket under the session's name, such as `wayland-1`, where
 * GTK would look for `wayland-0` without it; and the person's language and
 * formats.
 *
 * @param {NodeJS.ProcessEnv} [env] The session's environment.
 * @returns {string[]}
 */
function sessionEnvironment(env = process.env) {
  const args = Object.entries(env)
    .filter(([name, value]) => value && SESSION_VARIABLE.test(name))
    .map(([name, value]) => `--env=${name}=${value}`);
  // The build environment's own LC_ALL would outrank the session's locale.
  if (!env.LC_ALL) {
    args.push('--unset-env=LC_ALL');
  }
  return args;
}

module.exports = {
  APP_PROJECT,
  DEVELOPMENT_SUFFIX,
  buildDevelopment,
  buildOptions,
  developmentSandbox,
  findMetroPort,
  metroPortFrom,
  parsePort,
  sessionEnvironment,
  startMetro,
};
