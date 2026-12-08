/**
 * `@react-native-gtk/gtk/metro-config`: an app's Metro config, as
 * `expo/metro-config` is Expo's. `getDefaultConfig` is React Native's, made to
 * bundle for gtk (`withGtk`), with the router and the icons when the app
 * depends on them. The CLI gives it to Metro for an app without a
 * metro.config.js, and an app's own builds on it:
 *
 *   const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');
 *
 *   module.exports = getDefaultConfig(__dirname);
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {reactNativeOverrides} = require('../resolver');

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

/**
 * The config, made to bundle for gtk: on gtk, react-native's modules resolve
 * from the react-native the app has, with the platform's in place of those it
 * replaces (resolver.js).
 *
 * @param {import('metro-config').InputConfigT} config
 */
function withGtk(config) {
  const projectRoot = config.projectRoot ?? process.cwd();
  const {directoryOf, overrideOf} = reactNativeOverrides(
    path.dirname(require.resolve('react-native/package.json', {paths: [projectRoot]})),
  );
  const resolveRequest = config.resolver?.resolveRequest;
  return {
    ...config,
    resolver: {
      ...config.resolver,
      resolveRequest: (context, moduleName, platform) => {
        const resolve = resolveRequest ?? context.resolveRequest;
        if (platform !== 'gtk') {
          return resolve(context, moduleName, platform);
        }
        const dir = path.dirname(context.originModulePath);
        const override = overrideOf(dir, moduleName);
        if (override != null) {
          return {type: 'sourceFile', filePath: override};
        }
        const originDir = directoryOf(dir, moduleName);
        if (originDir === dir) {
          return resolve(context, moduleName, platform);
        }
        const originModulePath = path.join(originDir, path.basename(context.originModulePath));
        return resolve({...context, originModulePath}, moduleName, platform);
      },
    },
  };
}

/** @param {string} projectRoot */
function getDefaultConfig(projectRoot) {
  let config = withGtk(
    appRequire(projectRoot, '@react-native/metro-config').getDefaultConfig(projectRoot),
  );
  if (dependsOn(projectRoot, '@react-native-gtk/router')) {
    config = appRequire(projectRoot, '@react-native-gtk/router/metro').withRouter(config);
  }
  if (dependsOn(projectRoot, '@react-native-gtk/icons')) {
    config = appRequire(projectRoot, '@react-native-gtk/icons/metro').withIcons(config);
  }
  return config;
}

module.exports = {getDefaultConfig, withGtk};
