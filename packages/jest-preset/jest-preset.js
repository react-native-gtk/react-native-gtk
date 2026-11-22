/**
 * `preset: '@react-native-gtk/jest-preset'`: Jest's config for a React Native
 * GTK app, as `@react-native/jest-preset` is an Android and iOS app's, on
 * which it builds. Modules resolve as Metro resolves them for `--platform
 * gtk`: `react-native` is `@react-native-gtk/gtk`, and a `.gtk.js` file comes
 * before the others. Upstream's setup mocks React Native's native modules and
 * components, then each `@react-native-gtk` package the app has mocks its own
 * (setup.js), which forget what the app did before each test (reset.js).
 */

'use strict';

const path = require('node:path');

const upstream = require('@react-native/jest-preset');

const UPSTREAM_DIR = path.dirname(require.resolve('@react-native/jest-preset'));
const REACT_NATIVE_DIR = path.dirname(
  require.resolve('react-native/package.json', {paths: [UPSTREAM_DIR]}),
);
const GTK_DIR = path.dirname(require.resolve('@react-native-gtk/gtk/package.json'));

// Upstream's, with what it maps into react-native mapped into the gtk
// package, as Metro rewrites `react-native` through the platform's
// npmPackageName.
const moduleNameMapper = Object.fromEntries(
  Object.entries(upstream.moduleNameMapper).map(([pattern, target]) => [
    pattern,
    target.startsWith(REACT_NATIVE_DIR) ? GTK_DIR + target.slice(REACT_NATIVE_DIR.length) : target,
  ]),
);

module.exports = {
  ...upstream,
  haste: {
    defaultPlatform: 'gtk',
    platforms: ['gtk', 'native'],
  },
  moduleNameMapper,
  transform: {
    ...upstream.transform,
    '^.+\\.(js|ts|tsx)$': require.resolve('./transformer'),
  },
  // The packages ship TypeScript, and React Navigation, which the router and
  // the navigators import, ES modules.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-gtk|@react-navigation)/)',
  ],
  setupFiles: [...upstream.setupFiles, require.resolve('./setup')],
  setupFilesAfterEnv: [...(upstream.setupFilesAfterEnv ?? []), require.resolve('./reset')],
  testEnvironment: require.resolve('./environment'),
};
