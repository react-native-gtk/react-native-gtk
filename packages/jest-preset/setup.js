/**
 * Runs after upstream's setup: the mocks of the platform, then those of each
 * package with native code the app has, which each keeps next to that code,
 * in its jest/setup.js.
 */

'use strict';

const installed = require('./packages');

require('@react-native-gtk/gtk/jest/setup');

for (const name of [
  '@react-native-gtk/widgets',
  '@react-native-gtk/clipboard',
  '@react-native-gtk/file-system',
  '@react-native-gtk/notifications',
  '@react-native-gtk/sqlite',
  '@react-native-gtk/video',
]) {
  if (installed(name)) {
    require(`${name}/jest/setup`);
  }
}
