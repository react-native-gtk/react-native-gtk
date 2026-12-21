/**
 * What running a development build takes, which `run-gtk` and `drive-gtk`
 * share: building it in Flatpak's GNOME SDK, the sandbox it runs in, and Metro,
 * which it loads the app from. Without Flatpak, system.js builds it.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('./fail');
const {developmentDir, runLocked} = require('./flatpak/build');
const {finishArgs} = require('./flatpak/manifest');
const {metroConfigArgs} = require('./metroConfig');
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

const METRO_PORT = 8081;
// The platform's CMake project for apps, which builds the app, as the app's
// node_modules has it: a path that stays the same as the platform upgrades,
// so the build's CMake cache does too.
const APP_PROJECT = 'node_modules/@react-native-gtk/gtk/host/app';
const DEVELOPMENT_SUFFIX = '.Devel';
// The session's variables a development build gets: its display, and its locale.
const SESSION_VARIABLE = /^(WAYLAND_DISPLAY|LANG|LANGUAGE|LC_\w+)$/;

// What is serving Metro's port: nothing (null), or the directory of the project
// Metro runs in, or an empty string for anything else.
async function metroProject() {
  try {
    const response = await fetch(`http://localhost:${METRO_PORT}/status`);
    return (await response.text()) === 'packager-status:running'
      ? (response.headers.get('X-React-Native-Project-Root') ?? '')
      : '';
  } catch (/** @type {any} */ error) {
    return error.cause?.code === 'ECONNREFUSED' ? null : '';
  }
}

async function waitForMetro() {
  for (let attempt = 0; attempt < 120; attempt++) {
    if ((await metroProject()) != null) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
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
 * Starts Metro for the app in `root`, unless it runs: resolves to its process,
 * once it serves, or to null if it ran already. Fails if the port is another's.
 *
 * @param {string} root
 * @param {{reporter?: string, detached?: boolean, stdio: import('node:child_process').StdioOptions}} options
 *   `reporter`, a log reporter of Metro's; `detached`, for a Metro that
 *   outlives this command.
 * @returns {Promise<import('node:child_process').ChildProcess | null>}
 */
async function startMetro(root, {reporter, detached = false, stdio}) {
  const running = await metroProject();
  if (running != null) {
    if (!isThisProject(running, root)) {
      fail(
        `Port ${METRO_PORT} is taken by ${running === '' ? 'something other than Metro' : `Metro for ${running}`}, ` +
          'which this app would load from: stop it first.',
      );
    }
    return null;
  }
  const metro = childProcess.spawn(
    'npx',
    [
      '--no-install',
      'react-native',
      'start',
      '--no-interactive',
      ...(await metroConfigArgs(root)),
      ...(reporter != null ? ['--custom-log-reporter-path', reporter] : []),
    ],
    {cwd: root, detached, stdio},
  );
  if (!(await waitForMetro())) {
    metro.kill();
    fail(`Metro did not start on port ${METRO_PORT}.`);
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
      ...(prebuilt != null ? [`-DRNGTK_PREBUILT_DIR=${prebuilt}`] : []),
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
  METRO_PORT,
  buildDevelopment,
  buildOptions,
  developmentSandbox,
  sessionEnvironment,
  startMetro,
};
