/**
 * Finds the prebuilt host, which apps use rather than compiling it, and says
 * how an app's build gets the host. It's built in Flatpak's GNOME SDK, and runs
 * there.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {cmakePath} = require('./autolink');

const PREBUILT_HOST_PACKAGE = `@react-native-gtk/host-${process.platform}-${process.arch}`;
const HOST_DIR = path.join(__dirname, '..', 'host');

/**
 * The directory of the prebuilt host's package the app has installed for this
 * system, if any, whether or not it has the host in it.
 *
 * @param {string} root The app's directory.
 * @returns {string | null}
 */
function prebuiltHostPackage(root) {
  try {
    return path.dirname(
      // From the app alone, as the SDK's sandbox sees only the app's directory.
      require.resolve(`${PREBUILT_HOST_PACKAGE}/package.json`, {paths: [root]}),
    );
  } catch {
    return null;
  }
}

/**
 * The prebuilt host the app has installed for this system, if any. Its package
 * has nothing in it in this repository, where it's only filled to publish.
 *
 * @param {string} root The app's directory.
 * @returns {string | null}
 */
function prebuiltHostDir(root) {
  const dir = prebuiltHostPackage(root);
  return dir != null && fs.existsSync(path.join(dir, 'react-native-version.txt')) ? dir : null;
}

/**
 * How the app's build gets the host, unless it already has it: prebuilt, from
 * `prebuiltDir`, or with `findPrebuilt`, the app's own, if it has one, or
 * compiled. With `findPrebuilt`, the build depends on the prebuilt host's
 * package, so that it follows the host as it comes into the package or goes.
 *
 * @param {string} root The app's directory.
 * @param {{prebuiltDir?: string, findPrebuilt?: boolean}} options
 * @returns {{cmake: string[], dependsOn: string[]}}
 */
function hostCMake(root, {prebuiltDir, findPrebuilt}) {
  const prebuiltPackage = prebuiltDir == null && findPrebuilt ? prebuiltHostPackage(root) : null;
  const prebuilt = prebuiltDir ?? (prebuiltPackage != null ? prebuiltHostDir(root) : null);
  return {
    cmake: [
      'if(NOT TARGET rngtk::host)',
      ...(prebuilt != null
        ? [
            `  set(RNGTK_PREBUILT_DIR ${cmakePath(prebuilt)})`,
            `  include(${cmakePath(path.join(HOST_DIR, 'cmake/PrebuiltHost.cmake'))})`,
          ]
        : [`  add_subdirectory(${cmakePath(HOST_DIR)} rngtk-host)`]),
      'endif()',
    ],
    dependsOn: prebuiltPackage != null ? [prebuiltPackage] : [],
  };
}

module.exports = {PREBUILT_HOST_PACKAGE, hostCMake, prebuiltHostDir};
