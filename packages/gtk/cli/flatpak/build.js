/**
 * Builds the app for release as a Flatpak, from a manifest it generates, with
 * flatpak-builder, and installs it or writes a bundle to share.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {appProject} = require('../config');
const {fail} = require('../fail');
const {runLocked: runLockedCommand} = require('../lock');
const {developmentManifest, flatpakManifest} = require('./manifest');
const {
  BUILDER,
  FLATHUB,
  SDK_REFS,
  cacheDir,
  flatpakCommand,
  installRefs,
  runFlatpak,
} = require('./sdk');

// Where flatpak-builder keeps what it downloads and compiles for the app, which
// release and development builds share.
const stateDir = project => cacheDir(`${project.applicationId}-release`);

/**
 * Runs a Flatpak command that builds the app, one at a time (../lock.js).
 * flock runs on the system, as Flatpak does.
 *
 * @param {string[]} flatpak
 * @param {{applicationId: string}} project
 * @param {string[]} args
 * @param {string} cwd
 * @returns {Promise<boolean>}
 */
const runLocked = (flatpak, project, args, cwd) =>
  runLockedCommand(`${stateDir(project)}.lock`, ['flatpak', ...args], cwd, flatpak.slice(0, -1));

// Runs flatpak-builder, as runLocked runs any build.
const runBuilder = (flatpak, project, args, cwd) =>
  runLocked(flatpak, project, ['run', '--filesystem=host', BUILDER, ...args], cwd);

/**
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: 'install' | 'bundle', manifestOnly?: boolean}} options
 */
async function buildFlatpak(ctx, options) {
  const project = appProject(ctx);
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
      ...(options.output === 'bundle' ? [`--repo=${repo}`] : ['--user', '--install']),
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
    if (!run('build-bundle', `--runtime-repo=${FLATHUB}`, repo, bundle, project.applicationId)) {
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
 * @returns {Promise<{dir: string, changed: boolean}>} `changed` if the app must be
 *   configured again, to find its libraries.
 */
async function developmentDir(ctx, id) {
  const project = appProject(ctx);
  const manifest = developmentManifest(project, id, ctx.dependencies);
  const manifestPath = path.join(ctx.root, 'build/flatpak', `${id}.json`);
  const builtPath = path.join(ctx.root, 'build/flatpak', `${id}.built.json`);
  const built = fs.existsSync(builtPath) ? fs.readFileSync(builtPath, 'utf8') : null;
  const dir = cacheDir(`${id}-run`);

  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  if (text === built && fs.existsSync(dir)) {
    return {dir, changed: false};
  }
  fs.mkdirSync(path.dirname(manifestPath), {recursive: true});
  fs.writeFileSync(manifestPath, text);
  // A build that stops leaves the directory incomplete.
  fs.rmSync(builtPath, {force: true});
  const succeeded = await runBuilder(
    flatpakCommand(),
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
    fail("Setting up the app's build failed: see above.");
  }
  fs.writeFileSync(builtPath, text);
  return {dir, changed: true};
}

module.exports = {buildFlatpak, developmentDir, runBuilder, runLocked};
