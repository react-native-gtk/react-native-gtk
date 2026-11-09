/**
 * `react-native drive-gtk`: runs the app's development build on a headless
 * desktop of its own, and drives it a command at a time, as an agent
 * developing it does (@react-native-gtk/driver). `start` builds it as
 * `run-gtk` does, starts Metro unless it runs, and runs the driver's session
 * in the app's sandbox in the SDK, on a Weston built once for the driver
 * (flatpak/weston.js). `stop` ends the session, and the Metro `start` started.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {refreshAgentsSection} = require('./agentsSection');
const {flatpakProject} = require('./config');
const {buildDevelopment, developmentSandbox, startMetro} = require('./development');
const {fail} = require('./fail');
const {sdkArgs} = require('./flatpak/sdk');
const {westonForDriver} = require('./flatpak/weston');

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
 * @param {{colorScheme?: string}} args
 */
async function driveGtk([argv], ctx, args) {
  // The app's, which it develops with.
  let driverManifest;
  try {
    driverManifest = require.resolve('@react-native-gtk/driver/package.json', {paths: [ctx.root]});
  } catch {
    fail('drive-gtk needs the driver: npm install --save-dev @react-native-gtk/driver');
  }
  const driverDir = path.dirname(driverManifest);
  /** @type {typeof import('@react-native-gtk/driver')} */
  const {runCommand, sessionDir} = require(
    require.resolve('@react-native-gtk/driver', {paths: [ctx.root]}),
  );
  const dir = sessionDir();
  /** @type {Parameters<typeof runCommand>[1]} */
  const context = {name: 'react-native drive-gtk'};
  let commandArgv = argv;
  if (argv[0] === 'start') {
    if (argv.length > 1) {
      fail(`start takes no arguments: it runs this app.`);
    }
    const project = flatpakProject(ctx);
    const refreshed = refreshAgentsSection(ctx.root);
    if (refreshed != null) {
      console.log(`${refreshed}.`);
    }
    const {flatpak, sdkDir, executable, id} = await buildDevelopment(ctx, project);
    const {
      dir: westonDir,
      weston,
      inputModule,
      accessibilityReader,
    } = await westonForDriver(ctx.root, driverDir);
    context.app = [executable];
    context.weston = weston;
    context.inputModule = inputModule;
    context.accessibilityReader = accessibilityReader;
    // In the app's sandbox, which its Weston, the driver and the session's
    // directory are shared with, at the same paths.
    context.launch = sessionArgs => [
      ...flatpak,
      ...sdkArgs(
        sdkDir,
        ctx.root,
        developmentSandbox(ctx, project, id, [
          `--filesystem=${westonDir}:ro`,
          `--filesystem=${fs.realpathSync(driverDir)}:ro`,
          `--filesystem=${dir}`,
        ]),
      ),
      'node',
      ...sessionArgs,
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
    commandArgv = [
      'start',
      ...(args.colorScheme != null ? [`--color-scheme=${args.colorScheme}`] : []),
    ];
  }
  try {
    await runCommand(commandArgv, context);
  } catch (error) {
    if (argv[0] === 'start') {
      stopMetro(dir);
    }
    fail(/** @type {Error} */ (error).message);
  } finally {
    if (argv[0] === 'stop') {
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
  options: [
    {
      name: '--color-scheme <scheme>',
      description: "start's desktop light, by default, or dark",
    },
  ],
};
