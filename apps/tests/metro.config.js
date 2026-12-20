const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const {withGtk} = require('@react-native-gtk/gtk/metro-config');
const {withIcons} = require('@react-native-gtk/icons/metro');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to theirs in packages/.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/widgets'),
    path.join(workspaceRoot, 'packages/navigation'),
    path.join(workspaceRoot, 'packages/router'),
    path.join(workspaceRoot, 'packages/file-system'),
    path.join(workspaceRoot, 'packages/clipboard'),
    path.join(workspaceRoot, 'packages/icons'),
    path.join(workspaceRoot, 'packages/notifications'),
    path.join(workspaceRoot, 'packages/sqlite'),
    path.join(workspaceRoot, 'packages/video'),
    // The app template, whose app the website's quick start shows.
    path.join(workspaceRoot, 'packages/create-react-native-gtk/template'),
  ],
  // index.js registers the screens it finds.
  transformer: {unstable_allowRequireContext: true},
};

// React Native's, made to bundle for gtk, with the icons, rather than the
// platform's default, as the router's screens run their routes themselves,
// from directories of their own.
module.exports = mergeConfig(withIcons(withGtk(getDefaultConfig(__dirname))), config);
