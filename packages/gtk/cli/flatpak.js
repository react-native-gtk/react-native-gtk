/**
 * Builds the app for release as a Flatpak, from a manifest it generates, with
 * flatpak-builder, and installs it or writes a bundle to share.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {flatpakProject} = require('./config');
const {fail} = require('./fail');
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
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: 'install' | 'bundle', manifestOnly?: boolean}} options
 */
function buildFlatpak(ctx, options) {
  const project = flatpakProject(ctx);
  const outputDir = path.join(ctx.root, 'build/flatpak');
  const manifestPath = path.join(outputDir, `${project.applicationId}.json`);
  const manifest = flatpakManifest(ctx.root, project);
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

module.exports = {buildFlatpak};
