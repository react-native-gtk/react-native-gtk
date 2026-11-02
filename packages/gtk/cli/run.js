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
const readline = require('node:readline');

const {flatpakProject} = require('./config');
const {createDevScreen} = require('./devScreen');
const {fail} = require('./fail');
const {buildFlatpak, developmentDir, runLocked} = require('./flatpak/build');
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
const DEVELOPMENT_SUFFIX = '.Devel';
const STOP_TIMEOUT_MS = 3000;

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

// A development build in the SDK: what to run, in the sandbox as the app ships
// in, with the network too for Metro.
async function buildInSdk(ctx, project) {
  const root = ctx.root;
  const flatpak = flatpakCommand();
  if (!installRefs(flatpak, [...SDK_REFS, BUILDER])) {
    fail('Installing them failed: see above.');
  }
  const id = `${project.applicationId}${DEVELOPMENT_SUFFIX}`;
  const {dir: sdkDir, changed} = await developmentDir(ctx, id);
  const inSdk = sdkArgs(sdkDir, root);
  // By runtime, as what it compiled was for that runtime's libraries.
  const buildDir = path.join(root, `build/gnome-${RUNTIME_VERSION}`);
  const prebuilt = prebuiltHostDir(root);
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
      'gtk',
      '-B',
      buildDir,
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
  const developerEnv = Object.entries(process.env)
    .filter(([name]) => name.startsWith('RNGTK_'))
    .map(([name, value]) => `--env=${name}=${value}`);
  return [
    ...flatpak,
    ...sdkArgs(sdkDir, root, [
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
    ]),
    path.join(buildDir, 'bin', project.name),
  ];
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{mode?: string, verbose?: boolean}} args
 */
async function runGtk(_argv, ctx, args) {
  const root = ctx.root;
  const project = flatpakProject(ctx);
  const mode = args.mode ?? 'debug';
  if (mode !== 'debug' && mode !== 'release') {
    fail(`--mode is debug or release, not ${mode}.`);
  }
  const release = mode === 'release';
  let command;
  if (release) {
    await buildFlatpak(ctx, {output: 'install'});
    command = [...flatpakCommand(), 'run', project.applicationId];
  } else {
    command = await buildInSdk(ctx, project);
  }

  // A development build in a terminal shows its dev screen. A script, or an
  // agent, gets what the app writes as it is.
  const showsDevScreen = !release && process.stdin.isTTY === true && process.stdout.isTTY === true;

  // A development build loads the app from Metro.
  let metro = null;
  const running = release ? root : await metroProject();
  if (running == null) {
    metro = childProcess.spawn(
      'npx',
      [
        '--no-install',
        'react-native',
        'start',
        '--no-interactive',
        ...(await metroConfigArgs(root)),
        ...(showsDevScreen
          ? ['--custom-log-reporter-path', require.resolve('./metroReporter')]
          : []),
      ],
      {cwd: root, stdio: ['ignore', showsDevScreen ? 'pipe' : 'ignore', 'inherit']},
    );
    if (!(await waitForMetro())) {
      metro.kill();
      fail(`Metro did not start on port ${METRO_PORT}.`);
    }
  } else if (!isThisProject(running, root)) {
    fail(
      `Port ${METRO_PORT} is taken by ${running === '' ? 'something other than Metro' : `Metro for ${running}`}, ` +
        'which this app would load from: stop it first.',
    );
  }
  const app = childProcess.spawn(command[0], command.slice(1), {
    cwd: root,
    stdio: showsDevScreen ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
  // As Ctrl-C does, which Flatpak's commands pass on to the app, and they don't
  // pass on SIGTERM. In case it doesn't end, the app can't keep the terminal.
  let stopped = false;
  const stop = () => {
    stopped = true;
    app.kill('SIGINT');
    setTimeout(() => app.kill('SIGKILL'), STOP_TIMEOUT_MS).unref();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let screen = null;
  if (showsDevScreen) {
    screen = createDevScreen({
      name: project.name,
      port: METRO_PORT,
      verbose: args.verbose === true,
      onQuit: stop,
    });
    for (const stream of [app.stdout, app.stderr]) {
      if (stream != null) {
        readline.createInterface({input: stream}).on('line', screen.appLine);
      }
    }
    if (metro?.stdout != null) {
      readline.createInterface({input: metro.stdout}).on('line', screen.metroLine);
    }
  }
  const exitCode = await new Promise(resolve => app.once('exit', resolve));
  screen?.close();
  metro?.kill();
  // Stopping it, with a key or Ctrl-C, is no failure, whatever it exits with then.
  process.exitCode = stopped ? 0 : (exitCode ?? 0);
}

module.exports = {
  name: 'run-gtk',
  description:
    "Builds the app and runs it in Flatpak's GNOME SDK, with Metro for a development build, which in a terminal shows its keys and what the app logs.",
  func: runGtk,
  options: [
    {
      name: '--mode <mode>',
      description: 'debug, by default, or release, which builds, installs and runs the Flatpak',
    },
  ],
};
