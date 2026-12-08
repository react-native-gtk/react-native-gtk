/**
 * How react-native's modules resolve on gtk, which Metro (metro-config) and
 * Jest (@react-native-gtk/jest-preset) both follow: from the react-native the
 * app has, except for the platform's own modules, each of which takes the
 * place of the module at the same path in react-native. They are the files in
 * overrides/, written for gtk, and in patched/, react-native's with the
 * patches overrides.json lists, which the sync writes
 * (scripts/sync-react-native.mts). On gtk, `overrides/Libraries/Utilities/Platform.gtk.js`
 * is react-native's `Libraries/Utilities/Platform`, and
 * `overrides/Libraries/Utilities/NativePlatformConstantsGtk.js` a module
 * react-native's `Libraries/Utilities` doesn't have.
 *
 * Such a module is react-native's code, so its imports resolve as they would
 * from the file it replaces, except relative imports that leave its
 * directory, which reach the rest of this package.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const OVERRIDES_DIR = fs.realpathSync(path.join(__dirname, 'overrides'));
const PATCHED_DIR = path.join(__dirname, 'patched');

if (!fs.existsSync(PATCHED_DIR)) {
  throw new Error(
    `@react-native-gtk/gtk has no ${PATCHED_DIR}, which its sync writes: run \`pnpm sync\`.`,
  );
}

// The directories of the platform's modules.
const DIRS = [OVERRIDES_DIR, fs.realpathSync(PATCHED_DIR)];

// Each of the platform's modules, by the path in react-native of the module
// it is, without its extension.
const MODULES = new Map(
  DIRS.flatMap(dir =>
    fs
      .readdirSync(dir, {recursive: true, withFileTypes: true})
      .filter(entry => entry.isFile())
      .map(entry => {
        const file = path.join(entry.parentPath, entry.name);
        return [path.relative(dir, file).replace(/(\.gtk)?\.js$/, ''), file];
      }),
  ),
);

function isWithin(dir, file) {
  const relative = path.relative(dir, file);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * The platform's modules over the react-native package in `reactNativeDir`.
 *
 * @param {string} reactNativeDir
 */
function reactNativeOverrides(reactNativeDir) {
  const root = fs.realpathSync(reactNativeDir);

  /**
   * The directory `moduleName`, imported from a module in `dir`, resolves
   * from: for one of the platform's modules, that of react-native's module
   * it replaces.
   *
   * @param {string} dir
   * @param {string} moduleName
   */
  function directoryOf(dir, moduleName) {
    const modulesDir = DIRS.find(candidate => isWithin(candidate, dir));
    if (
      modulesDir == null ||
      (moduleName.startsWith('.') && !isWithin(modulesDir, path.resolve(dir, moduleName)))
    ) {
      return dir;
    }
    return path.join(root, path.relative(modulesDir, dir));
  }

  /**
   * The platform's module `moduleName`, imported from a module in `dir`, is,
   * or null.
   *
   * @param {string} dir
   * @param {string} moduleName
   * @returns {string | null}
   */
  function overrideOf(dir, moduleName) {
    let target;
    if (moduleName.startsWith('react-native/')) {
      target = path.join(root, moduleName.slice('react-native/'.length));
    } else if (moduleName.startsWith('.')) {
      target = path.resolve(directoryOf(dir, moduleName), moduleName);
    } else if (path.isAbsolute(moduleName)) {
      target = moduleName;
    } else {
      return null;
    }
    if (!isWithin(root, target)) {
      return null;
    }
    return MODULES.get(path.relative(root, target).replace(/\.js$/, '')) ?? null;
  }

  return {directoryOf, overrideOf};
}

module.exports = {OVERRIDES_DIR, reactNativeOverrides};
