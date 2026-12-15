/**
 * `react-native run-gtk`: builds the app and runs it, as `run-android` and
 * `run-ios` do. A development build runs in Flatpak's GNOME SDK, with Metro, so
 * the app has the libraries it ships with, and the system needs only Flatpak. A
 * release build is the Flatpak itself, installed for this user. Without
 * Flatpak, either builds with the system's libraries, and runs from the build.
 */

'use strict';

const childProcess = require('node:child_process');
const readline = require('node:readline');

const {refreshAgentsSection} = require('./agentsSection');
const {appProject, usesFlatpak} = require('./config');
const {createDevScreen} = require('./devScreen');
const {
  METRO_PORT,
  buildDevelopment,
  developmentSandbox,
  sessionEnvironment,
  startMetro,
} = require('./development');
const {fail} = require('./fail');
const {buildFlatpak} = require('./flatpak/build');
const {flatpakCommand, sdkArgs} = require('./flatpak/sdk');
const {buildWithSystem} = require('./system');

const STOP_TIMEOUT_MS = 3000;

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{mode?: string, verbose?: boolean}} args
 */
async function runGtk(_argv, ctx, args) {
  const root = ctx.root;
  const project = appProject(ctx);
  const refreshed = refreshAgentsSection(root);
  if (refreshed != null) {
    console.log(`${refreshed}.`);
  }
  const mode = args.mode ?? 'debug';
  if (mode !== 'debug' && mode !== 'release') {
    fail(`--mode is debug or release, not ${mode}.`);
  }
  const release = mode === 'release';
  let command;
  if (!usesFlatpak(project)) {
    command = [await buildWithSystem(ctx, project, {release})];
  } else if (release) {
    await buildFlatpak(ctx, {output: 'install'});
    command = [...flatpakCommand(), 'run', project.applicationId];
  } else {
    const {flatpak, sdkDir, executable, id} = await buildDevelopment(ctx, project);
    command = [
      ...flatpak,
      ...sdkArgs(sdkDir, root, developmentSandbox(ctx, project, id, sessionEnvironment())),
      executable,
    ];
  }

  // A development build in a terminal shows its dev screen. A script, or an
  // agent, gets what the app writes as it is.
  const showsDevScreen = !release && process.stdin.isTTY === true && process.stdout.isTTY === true;

  // A development build loads the app from Metro.
  const metro = release
    ? null
    : await startMetro(root, {
        reporter: showsDevScreen ? require.resolve('./metroReporter') : undefined,
        stdio: ['ignore', showsDevScreen ? 'pipe' : 'ignore', 'inherit'],
      });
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
  // Once its output is read to the end too, as the last of it says why it failed.
  const {code, signal} = await new Promise(resolve =>
    app.once('close', (code, signal) => resolve({code, signal})),
  );
  screen?.close(stopped ? null : {code, signal});
  metro?.kill();
  // Stopping it, with a key or Ctrl-C, is no failure, whatever it exits with then.
  process.exitCode = stopped ? 0 : (code ?? 1);
}

module.exports = {
  name: 'run-gtk',
  description:
    "Builds the app and runs it, in Flatpak's GNOME SDK unless app.json's gtk.flatpak is false, with Metro for a development build, which in a terminal shows its keys and what the app logs.",
  func: runGtk,
  options: [
    {
      name: '--mode <mode>',
      description:
        'debug, by default, or release, which builds, installs and runs the Flatpak, or without Flatpak, builds and runs the release build',
    },
  ],
};
