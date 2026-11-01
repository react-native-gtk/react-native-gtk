/**
 * Builds the app for release as a Flatpak, from a manifest it generates, with
 * flatpak-builder, and installs it or writes a bundle to share.
 */

'use strict';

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

/**
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: 'install' | 'bundle', manifestOnly?: boolean}} options
 */
function buildFlatpak(ctx, options) {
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
  const built = run(
    'run',
    '--filesystem=host',
    BUILDER,
    '--force-clean',
    '--ccache',
    `--state-dir=${builderDir}`,
    ...(options.output === 'bundle'
      ? [`--repo=${repo}`]
      : ['--user', '--install']),
    path.join(builderDir, 'app'),
    manifestPath,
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
 * The last manifest built, in build/flatpak, says what it holds.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {string} id The development build's application ID.
 * @returns {{dir: string | null, changed: boolean}} `changed` if the app must find
 *   its libraries again.
 */
function developmentDir(ctx, id) {
  const project = flatpakProject(ctx);
  const flatpak = flatpakCommand();
  const manifest = developmentManifest(project, id, ctx.dependencies);
  const manifestPath = path.join(ctx.root, 'build/flatpak', `${id}.json`);
  const built = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null;
  const dir = cacheDir(`${id}-run`);

  if (manifest == null) {
    if (built != null) {
      fs.rmSync(dir, {recursive: true, force: true});
      fs.rmSync(manifestPath);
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
  const succeeded = runFlatpak(
    flatpak,
    [
      'run',
      '--filesystem=host',
      BUILDER,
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
    fs.rmSync(manifestPath);
    fail("Building what the app's native packages need failed: see above.");
  }
  return {dir, changed: true};
}

module.exports = {buildFlatpak, developmentDir};
