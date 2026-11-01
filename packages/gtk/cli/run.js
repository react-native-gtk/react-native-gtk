/**
 * `react-native run-gtk`: builds the app and runs it, as `run-android` and
 * `run-ios` do. A development build runs in Flatpak's GNOME SDK, with Metro, so
 * the app has the libraries it ships with, and the system needs only Flatpak. A
 * release build is the Flatpak itself, installed for this user.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {buildFlatpak} = require('./flatpak');
const {
  BASE_FINISH_ARGS,
  CMAKE_ARGS,
  RUNTIME_VERSION,
  SDK_REFS,
  flatpakCommand,
  initBuildDir,
  installRefs,
  runFlatpak,
  sdkArgs,
} = require('./flatpak-tools');
const {prebuiltHostDir} = require('./prebuilt');

const METRO_PORT = 8081;
const DEVELOPMENT_SUFFIX = '.Devel';

// What is serving Metro's port: nothing (null), or the directory of the project
// Metro runs in, or an empty string for anything else.
async function metroProject() {
  try {
    const response = await fetch(`http://localhost:${METRO_PORT}/status`);
    return (await response.text()) === 'packager-status:running'
      ? (response.headers.get('X-React-Native-Project-Root') ?? '')
      : '';
  } catch (error) {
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

// Says why the app can't run, without a stack, which wouldn't help.
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function appExecutable(buildDir) {
  const bin = path.join(buildDir, 'bin');
  const [executable] = fs.readdirSync(bin);
  return path.join(bin, executable);
}

// A development build in the SDK: what to run, in the sandbox as the app ships
// in, with the network too for Metro, or null if it failed.
function buildInSdk(root, project) {
  const flatpak = flatpakCommand();
  if (flatpak == null) {
    fail(
      'The app builds and runs in Flatpak, which is not installed: see ' +
        'https://flatpak.org/setup/ for your system.',
    );
    return null;
  }
  if (project?.applicationId == null) {
    fail("Running in Flatpak needs an application ID: set app.json's gtk.applicationId.");
    return null;
  }
  if (!installRefs(flatpak, SDK_REFS)) {
    fail('Installing them failed: see above.');
    return null;
  }
  const id = `${project.applicationId}${DEVELOPMENT_SUFFIX}`;
  const sdkDir = initBuildDir(flatpak, `${id}-run`, id);
  if (sdkDir == null) {
    fail("Setting up Flatpak's SDK failed: see above.");
    return null;
  }
  const inSdk = sdkArgs(sdkDir, root);
  // By runtime, as what it compiled was for that runtime's libraries.
  const buildDir = path.join(root, `build/gnome-${RUNTIME_VERSION}`);
  const prebuilt = prebuiltHostDir(root);
  if (!fs.existsSync(path.join(buildDir, 'build.ninja'))) {
    if (prebuilt == null) {
      console.log('Compiling the host once, as there is no prebuilt one here.');
    }
    const configured = runFlatpak(
      flatpak,
      [
        ...inSdk,
        'cmake',
        '-S',
        'gtk',
        '-B',
        buildDir,
        ...CMAKE_ARGS,
        '-DCMAKE_BUILD_TYPE=Debug',
        ...(prebuilt != null ? [`-DRNGTK_PREBUILT_DIR=${prebuilt}`] : []),
      ],
      root,
    );
    if (!configured) {
      fail('Configuring the app failed: see above.');
      return null;
    }
  }
  if (!runFlatpak(flatpak, [...inSdk, 'cmake', '--build', buildDir], root)) {
    fail('Building the app failed: see above.');
    return null;
  }
  const finishArgs = project.flatpak?.finishArgs ?? [];
  const developerEnv = Object.entries(process.env)
    .filter(([name]) => name.startsWith('RNGTK_'))
    .map(([name, value]) => `--env=${name}=${value}`);
  return [
    ...flatpak,
    ...inSdk.slice(0, 1),
    ...BASE_FINISH_ARGS,
    ...finishArgs,
    '--share=network',
    `--own-name=${id}`,
    '--talk-name=org.freedesktop.portal.*',
    // `flatpak build` has no filtered accessibility bus, as `flatpak run` has.
    '--talk-name=org.a11y.Bus',
    '--filesystem=xdg-run/at-spi',
    ...developerEnv,
    ...inSdk.slice(1),
    appExecutable(buildDir),
  ];
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{mode?: string}} args
 */
async function runGtk(_argv, ctx, args) {
  const root = ctx.root;
  if (!fs.existsSync(path.join(root, 'gtk/CMakeLists.txt'))) {
    fail('The app has no gtk/ project: add it with `npx react-native init-gtk`.');
    return;
  }
  const mode = args.mode ?? 'debug';
  if (mode !== 'debug' && mode !== 'release') {
    fail(`--mode is debug or release, not ${mode}.`);
    return;
  }
  const release = mode === 'release';
  let command;
  if (release) {
    command = buildFlatpak(ctx, {output: 'install'})
      ? [...flatpakCommand(), 'run', ctx.project.gtk.applicationId]
      : null;
    process.exitCode = command == null ? 1 : process.exitCode;
  } else {
    command = buildInSdk(root, ctx.project.gtk);
  }
  if (command == null) {
    return;
  }

  // A development build loads the app from Metro.
  let metro = null;
  const running = release ? root : await metroProject();
  if (running == null) {
    metro = childProcess.spawn(
      'npx',
      ['--no-install', 'react-native', 'start', '--no-interactive'],
      {cwd: root, stdio: ['ignore', 'ignore', 'inherit']},
    );
    if (!(await waitForMetro())) {
      metro.kill();
      fail(`Metro did not start on port ${METRO_PORT}.`);
      return;
    }
  } else if (!isThisProject(running, root)) {
    fail(
      `Port ${METRO_PORT} is taken by ${running === '' ? 'something other than Metro' : `Metro for ${running}`}, ` +
        'which this app would load from: stop it first.',
    );
    return;
  }
  const app = childProcess.spawn(command[0], command.slice(1), {
    cwd: root,
    stdio: 'inherit',
  });
  const stop = () => app.kill();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await new Promise(resolve => app.once('exit', resolve));
  metro?.kill();
}

module.exports = {
  name: 'run-gtk',
  description:
    "Builds the app and runs it in Flatpak's GNOME SDK, with Metro for a development build.",
  func: runGtk,
  options: [
    {
      name: '--mode <mode>',
      description:
        'debug, by default, or release, which builds, installs and runs the Flatpak',
    },
  ],
};
