/**
 * `react-native drive-gtk`: runs the app's development build on a headless
 * desktop of its own, and drives it a command at a time, as an agent
 * developing it does (@react-native-gtk/driver). `start` builds it as
 * `run-gtk` does, starts Metro unless it runs, and runs the driver's session
 * in the app's sandbox in the SDK, with the driver prebuilt there
 * (@react-native-gtk/driver-linux-x64). `stop` ends the session, and the
 * Metro `start` started.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {refreshAgentsSection} = require('./agentsSection');
const {flatpakProject} = require('./config');
const {buildDevelopment, developmentSandbox, startMetro} = require('./development');
const {fail} = require('./fail');
const {sdkArgs} = require('./flatpak/sdk');

// The Metro `start` started, in the session's directory.
const METRO_PID = 'metro.pid';

/**
 * Stops the Metro `start` started for the session in `dir`, if it did.
 *
 * @param {string} dir
 */
function stopMetro(dir) {
  const file = path.join(dir, METRO_PID);
  if (!fs.existsSync(file)) {
    return;
  }
  try {
    // Its group, as npx starts Metro in a process of its own.
    process.kill(-Number(fs.readFileSync(file, 'utf8')), 'SIGTERM');
  } catch {}
  fs.rmSync(file, {force: true});
}

/**
 * @param {[string[]]} commanderArgs The command's arguments, as commander
 *   gives the ones its name declares.
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{session?: string, colorScheme?: string, idleTimeout?: string, json?: boolean}} args
 */
async function driveGtk([commandArgs], ctx, args) {
  // The driver's command line, with the options React Native's CLI took.
  const argv = [
    ...(args.session != null ? [`--session=${args.session}`] : []),
    ...commandArgs,
    ...(args.colorScheme != null ? [`--color-scheme=${args.colorScheme}`] : []),
    ...(args.idleTimeout != null ? [`--idle-timeout=${args.idleTimeout}`] : []),
    ...(args.json === true ? ['--json'] : []),
  ];
  // The app's, which it develops with.
  /** @type {typeof import('@react-native-gtk/driver')} */
  let driver;
  try {
    driver = await import(require.resolve('@react-native-gtk/driver', {paths: [ctx.root]}));
  } catch {
    fail('drive-gtk needs the driver: npm install --save-dev @react-native-gtk/driver');
  }
  const {PREBUILT_PACKAGE, prebuiltDriver, projectSession, runCommand, sessionDir} = driver;
  // The session the command names, or the app's, whose Metro `stop` stops.
  const dir = sessionDir(args.session ?? projectSession(ctx.root));
  /** @type {import('@react-native-gtk/driver').Context} */
  const context = {name: 'react-native drive-gtk', root: ctx.root};
  const start = commandArgs[0] === 'start';
  if (start) {
    if (commandArgs.length > 1) {
      fail('start takes no arguments: it runs this app.');
    }
    const executable = prebuiltDriver();
    if (executable == null) {
      fail(
        `drive-gtk needs the driver prebuilt for the SDK: npm install --save-dev ${PREBUILT_PACKAGE}`,
      );
    }
    const project = flatpakProject(ctx);
    const refreshed = refreshAgentsSection(ctx.root);
    if (refreshed != null) {
      console.log(`${refreshed}.`);
    }
    const {flatpak, sdkDir, executable: app, id} = await buildDevelopment(ctx, project);
    context.app = [app];
    context.driver = executable;
    // In the app's sandbox, which the driver and the session's directory
    // are shared with, at the same paths.
    context.launch = command => [
      ...flatpak,
      ...sdkArgs(
        sdkDir,
        ctx.root,
        developmentSandbox(ctx, project, id, [
          `--filesystem=${path.dirname(fs.realpathSync(executable))}:ro`,
          `--filesystem=${dir}`,
        ]),
      ),
      ...command,
    ];
    context.prepare = async sessionDirectory => {
      const log = fs.openSync(path.join(sessionDirectory, 'metro.log'), 'w');
      const metro = await startMetro(ctx.root, {detached: true, stdio: ['ignore', log, log]});
      fs.closeSync(log);
      if (metro != null) {
        fs.writeFileSync(path.join(sessionDirectory, METRO_PID), String(metro.pid));
        metro.unref();
      }
    };
  }
  try {
    await runCommand(argv, context);
  } catch (error) {
    if (start) {
      stopMetro(dir);
    }
    fail(/** @type {Error} */ (error).message);
  } finally {
    if (commandArgs[0] === 'stop') {
      stopMetro(dir);
    }
  }
}

module.exports = {
  // Its arguments, which commander gives only to a command that declares them.
  name: 'drive-gtk [arguments...]',
  description:
    "Runs the app's development build on a headless desktop of its own, and drives it a command at a time, with real input, as an agent developing it does: start, screenshot, tree, click, type, key, logs, stop. Run it with help for every command.",
  func: driveGtk,
  // The driver's, which it passes on.
  options: [
    {
      name: '--session <name>',
      description: "which session, to run several of the app at once, the app's by default",
    },
    {name: '--color-scheme <scheme>', description: "start's desktop light, by default, or dark"},
    {
      name: '--idle-timeout <minutes>',
      description: "how long start's session runs without a command, 60 by default",
    },
    {name: '--json', description: "tree's objects as data, with their refs"},
  ],
};
