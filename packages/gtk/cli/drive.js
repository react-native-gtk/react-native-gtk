/**
 * `react-native drive-gtk`: runs the app's development build on a headless
 * desktop of its own, and drives it a command at a time, as an agent
 * developing it does (@react-native-gtk/automation). `start` builds it as
 * `run-gtk` does, starts Metro unless it runs, and runs the automation tool's session
 * in the app's sandbox in the SDK, with the automation tool prebuilt there
 * (@react-native-gtk/automation-linux-x64), or without Flatpak, on the system,
 * where it runs too. `stop` ends the session, and the Metro `start` started.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {refreshAgentsSection} = require('./agentsSection');
const {appProject, usesFlatpak} = require('./config');
const {
  buildDevelopment,
  developmentSandbox,
  findMetroPort,
  parsePort,
  startMetro,
} = require('./development');
const {fail} = require('./fail');
const {sdkArgs} = require('./flatpak/sdk');
const {buildWithSystem} = require('./system');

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
 * @param {{session?: string, colorScheme?: string, idleTimeout?: string, scale?: string, json?: boolean, realTime?: boolean, port?: string}} args
 */
async function driveGtk([commandArgs], ctx, args) {
  // The automation tool's command line, with the options React Native's CLI took.
  const argv = [
    ...(args.session != null ? [`--session=${args.session}`] : []),
    ...commandArgs,
    ...(args.colorScheme != null ? [`--color-scheme=${args.colorScheme}`] : []),
    ...(args.idleTimeout != null ? [`--idle-timeout=${args.idleTimeout}`] : []),
    ...(args.scale != null ? [`--scale=${args.scale}`] : []),
    ...(args.json === true ? ['--json'] : []),
    ...(args.realTime === true ? ['--real-time'] : []),
  ];
  // The app's, which it develops with.
  /** @type {typeof import('@react-native-gtk/automation')} */
  let automation;
  try {
    automation = await import(require.resolve('@react-native-gtk/automation', {paths: [ctx.root]}));
  } catch {
    fail(
      'drive-gtk needs the automation tool: npm install --save-dev @react-native-gtk/automation',
    );
  }
  const {
    PREBUILT_PACKAGE,
    prebuiltAutomation,
    projectSession,
    recordingsDir,
    runCommand,
    sessionDir,
  } = automation;
  // The session the command names, or the app's, whose Metro `stop` stops.
  const session = args.session ?? projectSession(ctx.root);
  const dir = sessionDir(session);
  /** @type {import('@react-native-gtk/automation').Context} */
  const context = {name: 'react-native drive-gtk', root: ctx.root};
  const start = commandArgs[0] === 'start';
  if (!start && args.port != null) {
    fail('--port is for start, which starts Metro.');
  }
  if (start) {
    if (commandArgs.length > 1) {
      fail('start takes no arguments: it runs this app.');
    }
    const port = args.port != null ? parsePort(args.port) : undefined;
    const executable = prebuiltAutomation();
    if (executable == null) {
      fail(
        `drive-gtk needs the prebuilt automation tool: npm install --save-dev ${PREBUILT_PACKAGE}`,
      );
    }
    const project = appProject(ctx);
    const refreshed = refreshAgentsSection(ctx.root);
    if (refreshed != null) {
      console.log(`${refreshed}.`);
    }
    context.automation = executable;
    if (usesFlatpak(project)) {
      const {flatpak, sdkDir, executable: app, id} = await buildDevelopment(ctx, project);
      context.app = [app];
      // In the app's sandbox, which the automation tool, the session's directory
      // and its recordings' are shared with, at the same paths.
      context.launch = command => [
        ...flatpak,
        ...sdkArgs(
          sdkDir,
          ctx.root,
          developmentSandbox(ctx, project, id, [
            `--filesystem=${path.dirname(fs.realpathSync(executable))}:ro`,
            `--filesystem=${dir}`,
            `--filesystem=${recordingsDir(session)}`,
          ]),
        ),
        ...command,
      ];
    } else {
      context.app = [await buildWithSystem(ctx, project, {release: false})];
    }
    const metroPort = await findMetroPort(ctx.root, port);
    context.app.push(`--dev-server=localhost:${metroPort.port}`);
    context.prepare = async sessionDirectory => {
      if (metroPort.running) {
        return;
      }
      const log = fs.openSync(path.join(sessionDirectory, 'metro.log'), 'w');
      const metro = await startMetro(ctx.root, metroPort.port, {
        detached: true,
        stdio: ['ignore', log, log],
      });
      fs.closeSync(log);
      fs.writeFileSync(path.join(sessionDirectory, METRO_PID), String(metro.pid));
      metro.unref();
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
  // The automation tool's, which it passes on, and --port, the platform's.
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
    {name: '--scale <scale>', description: "start's screen's scale, 1 by default, or 2"},
    {name: '--json', description: "tree's objects as data, with their refs"},
    {name: '--real-time', description: "record's waits between commands, kept as they happened"},
    {
      name: '--port <port>',
      description:
        "the port start's Metro serves on, which only the app's own Metro may have, rather than the first free one from the Metro config's, 8081 unless it says otherwise",
    },
  ],
};
