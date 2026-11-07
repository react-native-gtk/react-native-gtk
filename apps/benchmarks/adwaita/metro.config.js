const {mergeConfig} = require('@react-native/metro-config');
const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to packages/gtk and packages/adwaita. What the
  // benchmarks' apps share is in the app around this one.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/adwaita'),
    path.join(workspaceRoot, 'packages/icons'),
    path.resolve(__dirname, '..'),
  ],
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
