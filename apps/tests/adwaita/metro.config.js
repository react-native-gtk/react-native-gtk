const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to packages/gtk, packages/adwaita and
  // packages/adwaita-navigation. The core tests' screens are in the app
  // around this one.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/adwaita'),
    path.join(workspaceRoot, 'packages/adwaita-navigation'),
    path.join(workspaceRoot, 'packages/icons'),
    path.join(workspaceRoot, 'packages/router'),
    path.resolve(__dirname, '../screens'),
  ],
  transformer: {unstable_allowRequireContext: true},
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
