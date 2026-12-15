/**
 * Builds the app with the system's tools and libraries, for an app that
 * doesn't use Flatpak (app.json's `gtk.flatpak` is false): with the platform's
 * CMake project for apps, as a distribution's package builds it. It compiles
 * the host, as the prebuilt one is built for Flatpak's GNOME SDK.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {APP_PROJECT, DEVELOPMENT_SUFFIX} = require('./development');
const {fail} = require('./fail');
const {shellQuote} = require('./flatpak/sdk');
const {runLocked} = require('./lock');

// What the build runs, which the system's packages provide.
const TOOLS = ['cmake', 'ninja', 'clang', 'clang++', 'pkg-config', 'flock'];
const DOCS = 'https://react-native-gtk.dev/guides/without-flatpak/';
// Where a release build installs, as a distribution's package does.
const INSTALL_PREFIX = '/usr';

const isOnPath = command =>
  childProcess.spawnSync('which', [command], {stdio: 'ignore'}).status === 0;

/**
 * The CMake commands that configure the app's build in `buildDir`: a
 * development build, which loads the app from Metro and is an app of its own
 * to the desktop, or a release build, which bundles it and installs in /usr.
 *
 * @param {string} root The app's directory.
 * @param {string} buildDir
 * @param {boolean} release
 * @returns {string[]}
 */
function configureArgs(root, buildDir, release) {
  return [
    'cmake',
    '-S',
    APP_PROJECT,
    '-B',
    buildDir,
    '-G',
    'Ninja',
    `-DRNGTK_APP_DIR=${root}`,
    '-DCMAKE_C_COMPILER=clang',
    '-DCMAKE_CXX_COMPILER=clang++',
    ...(release
      ? ['-DCMAKE_BUILD_TYPE=Release', `-DCMAKE_INSTALL_PREFIX=${INSTALL_PREFIX}`]
      : ['-DCMAKE_BUILD_TYPE=Debug', `-DRNGTK_APPLICATION_ID_SUFFIX=${DEVELOPMENT_SUFFIX}`]),
  ];
}

/**
 * Builds the app, configuring it the first time, and with `installDir`,
 * installs it there, as in /usr. Returns its executable, in the build, laid
 * out as installed, so a release build finds its bundle there too.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{name: string}} project
 * @param {{release: boolean, installDir?: string}} options
 * @returns {Promise<string>}
 */
async function buildWithSystem(ctx, project, {release, installDir}) {
  const root = ctx.root;
  const missing = TOOLS.filter(tool => !isOnPath(tool));
  if (missing.length > 0) {
    fail(
      `Building without Flatpak needs ${missing.join(', ')}, which the system lacks. ` +
        `Install them with its packages: see ${DOCS}`,
    );
  }
  const buildDir = path.join(root, 'build/system', release ? 'release' : 'debug');
  const steps = [];
  if (!fs.existsSync(path.join(buildDir, 'build.ninja'))) {
    console.log('Compiling the host once, as a build without Flatpak has no prebuilt one.');
    steps.push(configureArgs(root, buildDir, release));
  }
  steps.push(['cmake', '--build', buildDir]);
  if (installDir != null) {
    steps.push(['rm', '-rf', installDir]);
    steps.push(['env', `DESTDIR=${installDir}`, 'cmake', '--install', buildDir]);
  }
  // As one command, so that one lock holds for them all.
  const script = steps.map(step => step.map(shellQuote).join(' ')).join(' && ');
  if (!(await runLocked(`${buildDir}.lock`, ['sh', '-c', script], root))) {
    fail(
      'Building the app failed: see above. Without Flatpak, it builds with the ' +
        `system's libraries, which must be new enough: see ${DOCS}`,
    );
  }
  return path.join(buildDir, 'bin', project.name);
}

module.exports = {INSTALL_PREFIX, buildWithSystem, configureArgs};
