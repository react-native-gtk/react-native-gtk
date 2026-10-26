const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to packages/gtk and packages/adwaita.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/adwaita'),
  ],
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
