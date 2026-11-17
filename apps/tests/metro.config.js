const {mergeConfig} = require('@react-native/metro-config');
const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to theirs in packages/.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/adwaita'),
    path.join(workspaceRoot, 'packages/adwaita-navigation'),
    path.join(workspaceRoot, 'packages/file-system'),
    path.join(workspaceRoot, 'packages/icons'),
    path.join(workspaceRoot, 'packages/portals'),
    path.join(workspaceRoot, 'packages/video'),
  ],
  // index.js registers the screens it finds.
  transformer: {unstable_allowRequireContext: true},
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
