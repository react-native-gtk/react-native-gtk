/**
 * `preset: '@react-native-gtk/jest-preset'`: Jest's config for a React Native
 * GTK app, as `@react-native/jest-preset` is an Android and iOS app's, on
 * which it builds. Modules resolve as Metro resolves them for `--platform
 * gtk`: react-native's, with the platform's modules in place of those they
 * replace (resolver.js), and a `.gtk.js` file before the others. Upstream's
 * setup mocks React Native's native modules and components, then each
 * `@react-native-gtk` package the app has mocks its own (setup.js), which
 * forget what the app did before each test (reset.js).
 */

'use strict';

const upstream = require('@react-native/jest-preset');

module.exports = {
  ...upstream,
  haste: {
    defaultPlatform: 'gtk',
    platforms: ['gtk', 'native'],
  },
  resolver: require.resolve('./resolver'),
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
