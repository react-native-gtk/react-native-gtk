/**
 * The Metro config the CLI runs Metro with: the app's own, which Metro finds
 * itself, or, for an app without one, the platform's default, as Expo's apps
 * need none.
 */

'use strict';

const path = require('node:path');

const DEFAULT_CONFIG = path.join(__dirname, '../metro-config/default.js');

/**
 * The default config's path, for an app without a config of its own, or null.
 * @param {string} root
 * @returns {Promise<string | null>}
 */
async function defaultMetroConfig(root) {
  // Metro's own search, from the metro-config the app's React Native uses.
  const reactNativeConfig = require.resolve('@react-native/metro-config', {paths: [root]});
  const {resolveConfig} = require(require.resolve('metro-config', {paths: [reactNativeConfig]}));
  return (await resolveConfig(undefined, root)).isEmpty ? DEFAULT_CONFIG : null;
}

/**
 * What to add to `react-native start` or `react-native bundle`.
 * @param {string} root
 */
async function metroConfigArgs(root) {
  const config = await defaultMetroConfig(root);
  return config != null ? ['--config', config] : [];
}

module.exports = {defaultMetroConfig, metroConfigArgs};
