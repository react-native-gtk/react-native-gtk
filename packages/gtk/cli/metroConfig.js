/**
 * The Metro config the CLI runs Metro with: the app's own, which Metro finds
 * itself, or, for an app without one, the platform's default, as Expo's apps
 * need none.
 */

'use strict';

const path = require('node:path');

const {OVERRIDES_DIR} = require('../resolver');
const {fail} = require('./fail');

const DEFAULT_CONFIG = path.join(__dirname, '../metro-config/default.js');

/**
 * The default config's path, for an app without a config of its own, or null
 * for an app's own, which must bundle for gtk.
 * @param {string} root
 * @returns {Promise<string | null>}
 */
async function defaultMetroConfig(root) {
  const metroConfig = appMetroConfig(root);
  if ((await metroConfig.resolveConfig(undefined, root)).isEmpty) {
    return DEFAULT_CONFIG;
  }
  await checkMetroConfig(root, metroConfig);
  return null;
}

// Metro's config module, of the metro-config the app's React Native uses.
function appMetroConfig(root) {
  const reactNativeConfig = require.resolve('@react-native/metro-config', {paths: [root]});
  return require(require.resolve('metro-config', {paths: [reactNativeConfig]}));
}

// Stops when the app's own config doesn't resolve React Native's modules for
// gtk (withGtk), as one written for Android and iOS doesn't: its bundle would
// fail on the first module gtk replaces.
async function checkMetroConfig(root, metroConfig) {
  const config = await metroConfig.loadConfig({cwd: root});
  const unresolved = new Error();
  let resolved = null;
  try {
    resolved = config.resolver.resolveRequest?.(
      {
        originModulePath: path.join(root, 'index.js'),
        resolveRequest: () => {
          throw unresolved;
        },
      },
      'react-native/Libraries/Utilities/Platform',
      'gtk',
    );
  } catch (error) {
    if (error !== unresolved) {
      // Something of the app's own, which can't tell.
      return;
    }
  }
  if (resolved?.filePath !== path.join(OVERRIDES_DIR, 'Libraries/Utilities/Platform.gtk.js')) {
    fail(
      "The app's Metro config doesn't resolve React Native's modules for gtk. Wrap React " +
        "Native's in withGtk, from @react-native-gtk/gtk/metro-config: " +
        'module.exports = withGtk(getDefaultConfig(__dirname)).',
    );
  }
}

/**
 * What to add to `react-native start` or `react-native bundle`.
 * @param {string} root
 */
async function metroConfigArgs(root) {
  const config = await defaultMetroConfig(root);
  return config != null ? ['--config', config] : [];
}

/**
 * The port the Metro config gives Metro, the app's own or the platform's
 * default, as `react-native start` serves on it without `--port`.
 * @param {string} root
 * @returns {Promise<number>}
 */
async function metroConfigPort(root) {
  const metroConfig = appMetroConfig(root);
  const own = !(await metroConfig.resolveConfig(undefined, root)).isEmpty;
  const config = await metroConfig.loadConfig({
    cwd: root,
    ...(own ? {} : {config: DEFAULT_CONFIG}),
  });
  return config.server.port;
}

module.exports = {defaultMetroConfig, metroConfigArgs, metroConfigPort};
