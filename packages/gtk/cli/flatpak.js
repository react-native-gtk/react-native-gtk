/**
 * `react-native flatpak-gtk`: builds the app as a Flatpak, from a manifest it
 * generates, with flatpak-builder, then installs and runs it, or writes a
 * bundle to share.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {buildRefs, flatpakManifest} = require('./flatpak-manifest');

const BUILDER = 'org.flatpak.Builder';
const FLATHUB = 'https://dl.flathub.org/repo/flathub.flatpakrepo';

const isOnPath = command =>
  childProcess.spawnSync('which', [command], {stdio: 'ignore'}).status === 0;

// How to run Flatpak here: inside a container, such as a Toolbx one, it's the
// system's, which flatpak-spawn reaches.
function flatpakCommand() {
  if (isOnPath('flatpak')) {
    return ['flatpak'];
  }
  if (isOnPath('flatpak-spawn')) {
    return ['flatpak-spawn', '--host', 'flatpak'];
  }
  return null;
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{bundle?: boolean, manifestOnly?: boolean}} args
 */
function flatpakGtk(_argv, ctx, args) {
  const fail = message => {
    console.error(message);
    process.exitCode = 1;
  };
  const project = ctx.project.gtk;
  if (project == null) {
    fail('The app has no gtk/ project: add it with `npx react-native init-gtk`.');
    return;
  }
  if (project.applicationId == null) {
    fail("A Flatpak needs an application ID: set app.json's gtk.applicationId.");
    return;
  }
  const outputDir = path.join(ctx.root, 'build/flatpak');
  const manifestPath = path.join(outputDir, `${project.applicationId}.json`);
  let manifest;
  try {
    manifest = flatpakManifest(ctx.root, project);
  } catch (error) {
    fail(error.message);
    return;
  }
  fs.mkdirSync(outputDir, {recursive: true});
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${path.relative(ctx.root, manifestPath)}.`);
  if (args.manifestOnly) {
    return;
  }

  const flatpak = flatpakCommand();
  if (flatpak == null) {
    fail(
      'Flatpak is not installed: see https://flatpak.org/setup/ for your system.',
    );
    return;
  }
  const run = (...commandArgs) =>
    childProcess.spawnSync(flatpak[0], [...flatpak.slice(1), ...commandArgs], {
      cwd: ctx.root,
      stdio: 'inherit',
    }).status === 0;
  const isInstalled = ref =>
    childProcess.spawnSync(flatpak[0], [...flatpak.slice(1), 'info', ref], {
      stdio: 'ignore',
    }).status === 0;

  const missing = [...buildRefs(), BUILDER].filter(ref => !isInstalled(ref));
  if (missing.length > 0) {
    console.log(`\nInstalling what the build needs: ${missing.join(', ')}.`);
    if (
      !run('remote-add', '--user', '--if-not-exists', 'flathub', FLATHUB) ||
      !run('install', '--user', '--noninteractive', 'flathub', ...missing)
    ) {
      fail('Installing them failed: see above.');
      return;
    }
  }

  // The first build compiles the host, once.
  // Outside the app, as React Native's CLI searches all of its directories
  // each time it runs, and can't read all that a build makes.
  const builderDir = path.join(
    process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache'),
    'react-native-gtk/flatpak',
    project.applicationId,
  );
  const repo = path.join(builderDir, 'repo');
  const built = run(
    'run',
    '--filesystem=host',
    BUILDER,
    '--force-clean',
    '--ccache',
    `--state-dir=${builderDir}`,
    ...(args.bundle ? [`--repo=${repo}`] : ['--user', '--install']),
    path.join(builderDir, 'app'),
    manifestPath,
  );
  if (!built) {
    fail('Building the Flatpak failed: see above.');
    return;
  }
  if (args.bundle) {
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
      return;
    }
    console.log(`Wrote ${path.relative(ctx.root, bundle)}.`);
    return;
  }
  if (!run('run', project.applicationId)) {
    process.exitCode = 1;
  }
}

module.exports = {
  name: 'flatpak-gtk',
  description: 'Builds the app as a Flatpak, installs it for this user and runs it.',
  func: flatpakGtk,
  options: [
    {
      name: '--bundle',
      description: 'Writes a bundle to share, rather than installing and running it',
    },
    {
      name: '--manifest-only',
      description: "Writes the manifest, build/flatpak/<application ID>.json, and stops",
    },
  ],
};
