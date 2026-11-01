/**
 * Builds the app for release as a Flatpak, from a manifest it generates, with
 * flatpak-builder, and installs it or writes a bundle to share.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {flatpakManifest} = require('./flatpak-manifest');
const {
  BUILDER,
  FLATHUB,
  SDK_REFS,
  cacheDir,
  flatpakCommand,
  installRefs,
  runFlatpak,
} = require('./flatpak-tools');

/**
 * Says what went wrong, if anything: whether it succeeded.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: 'install' | 'bundle', fromSource?: boolean, manifestOnly?: boolean}} options
 */
function buildFlatpak(ctx, options) {
  const fail = message => {
    console.error(message);
    return false;
  };
  const project = ctx.project.gtk;
  if (project == null) {
    return fail('The app has no gtk/ project: add it with `npx react-native init-gtk`.');
  }
  if (project.applicationId == null) {
    return fail("A Flatpak needs an application ID: set app.json's gtk.applicationId.");
  }
  const outputDir = path.join(ctx.root, 'build/flatpak');
  const manifestPath = path.join(outputDir, `${project.applicationId}.json`);
  let manifest;
  try {
    manifest = flatpakManifest(ctx.root, project, {
      fromSource: options.fromSource,
    });
  } catch (error) {
    return fail(error.message);
  }
  fs.mkdirSync(outputDir, {recursive: true});
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${path.relative(ctx.root, manifestPath)}.`);
  if (options.manifestOnly) {
    return true;
  }

  const flatpak = flatpakCommand();
  if (flatpak == null) {
    return fail(
      'Flatpak is not installed: see https://flatpak.org/setup/ for your system.',
    );
  }
  const run = (...commandArgs) => runFlatpak(flatpak, commandArgs, ctx.root);
  if (!installRefs(flatpak, [...SDK_REFS, BUILDER])) {
    return fail('Installing them failed: see above.');
  }

  const builderDir = cacheDir(`${project.applicationId}-release`);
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
    return fail('Building the Flatpak failed: see above.');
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
      return fail('Writing the bundle failed: see above.');
    }
    console.log(`Wrote ${path.relative(ctx.root, bundle)}.`);
  }
  return true;
}

module.exports = {buildFlatpak};
