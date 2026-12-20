/**
 * Starts each test as a new app starts: the mocks that keep what the app did,
 * such as the files it wrote, forget it (each package's jest/reset).
 */

'use strict';

const installed = require('./packages');

const resets = [
  '@react-native-gtk/gtk',
  '@react-native-gtk/clipboard',
  '@react-native-gtk/file-system',
  '@react-native-gtk/notifications',
  '@react-native-gtk/sqlite',
  '@react-native-gtk/video',
]
  .filter(installed)
  .map(name => require(`${name}/jest/reset`).default);

beforeEach(() => resets.forEach(reset => reset()));
