/**
 * `react-native run-gtk`: builds the app and runs it, as `run-android` and
 * `run-ios` do, with Metro for a development build.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const {checks} = require('./checks');

const METRO_PORT = 8081;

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

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{release?: boolean}} args
 */
async function runGtk(_argv, ctx, args) {
  const root = ctx.root;
  if (!fs.existsSync(path.join(root, 'gtk/CMakeLists.txt'))) {
    fail('The app has no gtk/ project: add it with `npx react-native init-gtk`.');
    return;
  }
  if (!canBuild(root)) {
    return;
  }
  const release = args.release === true;
  const buildDir = path.join(root, 'build', release ? 'gtk-release' : 'gtk');
  if (!fs.existsSync(path.join(buildDir, 'build.ninja'))) {
    const configured = run(
      'cmake',
      [
        '-S',
        'gtk',
        '-B',
        buildDir,
        '-G',
        'Ninja',
        '-DCMAKE_C_COMPILER=clang',
        '-DCMAKE_CXX_COMPILER=clang++',
        `-DCMAKE_BUILD_TYPE=${release ? 'Release' : 'Debug'}`,
      ],
      root,
    );
    if (!configured) {
      fail('Configuring the app failed: see above.');
      return;
    }
  }
  if (!run('cmake', ['--build', buildDir], root)) {
    fail('Building the app failed: see above.');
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
  const app = childProcess.spawn(appExecutable(buildDir), [], {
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
  description: 'Builds the app and runs it, with Metro for a development build.',
  func: runGtk,
  options: [
    {name: '--release', description: 'Builds for release, running its bundle'},
  ],
};
