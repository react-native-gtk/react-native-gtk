/**
 * Builds the app for release as a Flatpak, from a manifest it generates, with
 * flatpak-builder, and installs it or writes a bundle to share.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {flatpakProject} = require('../config');
const {fail} = require('../fail');
const {developmentManifest, flatpakManifest} = require('./manifest');
const {
  BUILDER,
  FLATHUB,
  SDK_REFS,
  cacheDir,
  flatpakCommand,
  initBuildDir,
  installRefs,
  runFlatpak,
} = require('./sdk');

// Where flatpak-builder keeps what it downloads and compiles for the app, which
// release and development builds share.
const stateDir = project => cacheDir(`${project.applicationId}-release`);

// What flock exits with if another build holds the lock.
const LOCKED = 75;
// How long to wait for the lock. A build that has finished holds it a moment
// longer, about a second, through what it leaves stopping in the background.
const LOCK_WAIT_SECONDS = 10;
// What a shell exits with after SIGINT.
const INTERRUPTED = 130;
const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/**
 * Runs a Flatpak command that builds the app, which can take many minutes:
 * whether it succeeded.
 *
 * Only one builds an app at a time. The kernel's lock on the file goes with the
 * last process of the build, so it outlives this command if this is killed
 * outright, and never needs clearing. flock runs on the system, as Flatpak does.
 * --no-fork makes it replace itself with Flatpak: otherwise it takes the signals
 * below itself, and the build carries on.
 *
 * Stopping this command stops the build, with SIGINT, the signal Flatpak's
 * commands pass on.
 *
 * @param {string[]} flatpak
 * @param {{applicationId: string}} project
 * @param {string[]} args
 * @param {string} cwd
 * @returns {Promise<boolean>}
 */
async function runLocked(flatpak, project, args, cwd) {
  const lock = `${stateDir(project)}.lock`;
  fs.mkdirSync(path.dirname(lock), {recursive: true});
  /** @type {string[]} */
  const command = [
    ...flatpak.slice(0, -1),
    'flock',
    `--timeout=${LOCK_WAIT_SECONDS}`,
    '--no-fork',
    `--conflict-exit-code=${LOCKED}`,
    lock,
    'flatpak',
    ...args,
  ];
  const builder = childProcess.spawn(command[0], command.slice(1), {
    cwd,
    stdio: 'inherit',
  });
  let stopped = false;
  const stop = () => {
    stopped = true;
    builder.kill('SIGINT');
  };
  STOP_SIGNALS.forEach(signal => process.on(signal, stop));
  const status = await new Promise(resolve => {
    builder.once('error', () => resolve(null));
    builder.once('close', resolve);
  });
  STOP_SIGNALS.forEach(signal => process.off(signal, stop));
  if (stopped) {
    process.exit(INTERRUPTED);
  }
  if (status === LOCKED) {
    fail('Another build of this app is running: wait for it to finish, or stop it.');
  }
  return status === 0;
}

// Runs flatpak-builder, as runLocked runs any build.
const runBuilder = (flatpak, project, args, cwd) =>
  runLocked(flatpak, project, ['run', '--filesystem=host', BUILDER, ...args], cwd);

/**
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: 'install' | 'bundle', manifestOnly?: boolean}} options
 */
async function buildFlatpak(ctx, options) {
  const project = flatpakProject(ctx);
  const outputDir = path.join(ctx.root, 'build/flatpak');
  const manifestPath = path.join(outputDir, `${project.applicationId}.json`);
  const manifest = flatpakManifest(ctx.root, project, ctx.dependencies);
  fs.mkdirSync(outputDir, {recursive: true});
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${path.relative(ctx.root, manifestPath)}.`);
  if (options.manifestOnly) {
    return;
  }

  const flatpak = flatpakCommand();
  const run = (...commandArgs) => runFlatpak(flatpak, commandArgs, ctx.root);
  if (!installRefs(flatpak, [...SDK_REFS, BUILDER])) {
    fail('Installing them failed: see above.');
  }

  const builderDir = stateDir(project);
  const repo = path.join(builderDir, 'repo');
  const built = await runBuilder(
    flatpak,
    project,
    [
      '--force-clean',
      '--ccache',
      `--state-dir=${builderDir}`,
      ...(options.output === 'bundle'
        ? [`--repo=${repo}`]
        : ['--user', '--install']),
      path.join(builderDir, 'app'),
      manifestPath,
    ],
    ctx.root,
  );
  if (!built) {
    fail('Building the Flatpak failed: see above.');
  }
  if (options.output === 'bundle') {
    const bundle = path.join(outputDir, `${project.name}.flatpak`);
    if (
      !run(
        'build-bundle',
        `--runtime-repo=${FLATHUB}`,
        repo,
        bundle,
        project.applicationId,
      )
    ) {
      fail('Writing the bundle failed: see above.');
    }
    console.log(`Wrote ${path.relative(ctx.root, bundle)}.`);
  }
}

/**
 * The directory a development build runs commands in, `flatpak build`'s, with
 * what the app's native packages need built into it, only when that changes.
 * A copy of the last manifest that built, in build/flatpak, says what it holds,
 * written only once it has, as a build may be stopped.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {string} id The development build's application ID.
 * @returns {Promise<{dir: string | null, changed: boolean}>} `changed` if the app
 *   must be configured again, to find its libraries.
 */
async function developmentDir(ctx, id) {
  const project = flatpakProject(ctx);
  const flatpak = flatpakCommand();
  const manifest = developmentManifest(project, id, ctx.dependencies);
  const manifestPath = path.join(ctx.root, 'build/flatpak', `${id}.json`);
  const builtPath = path.join(ctx.root, 'build/flatpak', `${id}.built.json`);
  const built = fs.existsSync(builtPath) ? fs.readFileSync(builtPath, 'utf8') : null;
  const dir = cacheDir(`${id}-run`);

  if (manifest == null) {
    if (built != null) {
      fs.rmSync(dir, {recursive: true, force: true});
      fs.rmSync(builtPath);
    }
    return {dir: initBuildDir(flatpak, `${id}-run`, id), changed: built != null};
  }

  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  if (text === built && fs.existsSync(dir)) {
    return {dir, changed: false};
  }
  if (!installRefs(flatpak, [BUILDER])) {
    fail('Installing it failed: see above.');
  }
  fs.mkdirSync(path.dirname(manifestPath), {recursive: true});
  fs.writeFileSync(manifestPath, text);
  // A build that stops leaves the directory incomplete.
  fs.rmSync(builtPath, {force: true});
  const succeeded = await runBuilder(
    flatpak,
    project,
    [
      '--force-clean',
      '--ccache',
      `--state-dir=${stateDir(project)}`,
      `--stop-at=${project.name}`,
      dir,
      manifestPath,
    ],
    ctx.root,
  );
  if (!succeeded) {
    fail("Building what the app's native packages need failed: see above.");
  }
  fs.writeFileSync(builtPath, text);
  return {dir, changed: true};
}

module.exports = {buildFlatpak, developmentDir, runBuilder, runLocked};
