/**
 * `@react-native-gtk/gtk/metro-config`: an app's Metro config, as
 * `expo/metro-config` is Expo's. `getDefaultConfig` is React Native's, with
 * the router and the icons when the app depends on them. The CLI gives it to
 * Metro for an app without a metro.config.js, and an app's own builds on it:
 *
 *   const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');
 *
 *   module.exports = getDefaultConfig(__dirname);
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

// What the app has, rather than this package, as it's the app's to choose.
function appRequire(projectRoot, id) {
  return require(require.resolve(id, {paths: [projectRoot]}));
}

function dependsOn(projectRoot, name) {
  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  return [manifest.dependencies, manifest.devDependencies].some(
    dependencies => dependencies?.[name] != null,
  );
}

/** @param {string} projectRoot */
function getDefaultConfig(projectRoot) {
  let config = appRequire(projectRoot, '@react-native/metro-config').getDefaultConfig(projectRoot);
  if (dependsOn(projectRoot, '@react-native-gtk/router')) {
    config = appRequire(projectRoot, '@react-native-gtk/router/metro').withRouter(config);
  }
  if (dependsOn(projectRoot, '@react-native-gtk/icons')) {
    config = appRequire(projectRoot, '@react-native-gtk/icons/metro').withIcons(config);
  }
  return config;
}

module.exports = {getDefaultConfig};
