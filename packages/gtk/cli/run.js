/**
 * `react-native run-gtk`: builds the app and runs it, as `run-android` and
 * `run-ios` do. A development build runs in Flatpak's GNOME SDK, with Metro, so
 * the app has the libraries it ships with, and the system needs only Flatpak. A
 * release build is the Flatpak itself, installed for this user. `--native` uses
 * the system's libraries instead.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const {checks} = require('./checks');
const {buildFlatpak} = require('./flatpak');
const {
  BASE_FINISH_ARGS,
  CMAKE_ARGS,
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

function run(command, args, cwd) {
  const result = childProcess.spawnSync(command, args, {cwd, stdio: 'inherit'});
  return result.status === 0;
}

const isListening = port =>
  new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });

async function waitForPort(port) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await isListening(port)) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

// Says why the app can't run, without a stack, which wouldn't help.
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

// What stops the build, explained, rather than CMake's or a compiler's errors,
// and what won't stop it but will surprise, such as compiling the host.
function canBuild(root) {
  const results = checks(root);
  const failed = results.filter(check => !check.ok);
  for (const {name, ok, warning, detail, fix} of results) {
    if (!ok || warning) {
      console.error(`${ok ? '!' : '✗'} ${name}: ${detail}\n    ${fix}`);
    }
  }
  if (failed.length > 0) {
    fail("\nThis system can't build the app yet.");
  }
  return failed.length === 0;
}

function appExecutable(buildDir) {
  const bin = path.join(buildDir, 'bin');
  const [executable] = fs.readdirSync(bin);
  return path.join(bin, executable);
}

// Builds with the system's libraries, in either mode: what to run, or null if it failed.
function buildNative(root, release) {
  if (!canBuild(root)) {
    return null;
  }
  const buildDir = path.join(
    root,
    'build',
    release ? 'gtk-native-release' : 'gtk-native',
  );
  if (!fs.existsSync(path.join(buildDir, 'build.ninja'))) {
    const configured = run(
      'cmake',
      [
        '-S',
        'gtk',
        '-B',
        buildDir,
        ...CMAKE_ARGS,
        `-DCMAKE_BUILD_TYPE=${release ? 'Release' : 'Debug'}`,
      ],
      root,
    );
    if (!configured) {
      fail('Configuring the app failed: see above.');
      return null;
    }
  }
  if (!run('cmake', ['--build', buildDir], root)) {
    fail('Building the app failed: see above.');
    return null;
  }
  return [appExecutable(buildDir)];
}

// A development build in the SDK: what to run, in the sandbox as the app ships
// in, with the network too for Metro, or null if it failed.
function buildInSdk(root, project) {
  const flatpak = flatpakCommand();
  if (flatpak == null) {
    fail(
      'The app builds and runs in Flatpak, which is not installed: see ' +
        "https://flatpak.org/setup/ for your system.\nTo use this system's " +
        'GTK and libadwaita instead, run it with --native.',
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
  const buildDir = path.join(root, 'build/gtk');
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
  if (!finishArgs.includes('--share=network')) {
    console.warn(
      'This development build can reach the network, for Metro. A Flatpak of the ' +
        "app can't, unless app.json's gtk.flatpak.finishArgs has --share=network.",
    );
  }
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
 * @param {{mode?: string, native?: boolean}} args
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
  if (args.native) {
    command = buildNative(root, release);
  } else if (release) {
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
  if (!release && !(await isListening(METRO_PORT))) {
    metro = childProcess.spawn(
      'npx',
      ['--no-install', 'react-native', 'start', '--no-interactive'],
      {cwd: root, stdio: ['ignore', 'ignore', 'inherit']},
    );
    if (!(await waitForPort(METRO_PORT))) {
      metro.kill();
      fail(`Metro did not start on port ${METRO_PORT}.`);
      return;
    }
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
    {
      name: '--native',
      description: "Builds with this system's libraries, rather than in Flatpak's SDK",
    },
  ],
};
