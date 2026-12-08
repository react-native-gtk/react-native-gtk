const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const {withGtk} = require('@react-native-gtk/gtk/metro-config');
const {withIcons} = require('@react-native-gtk/icons/metro');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '../../..');

const config = {
  // Dependencies are hoisted to the workspace root, and the platform's
  // packages are symlinks to packages/gtk, packages/adwaita and
  // packages/adwaita-navigation. The core tests' screens, and what the
  // screens share, are in the app around this one.
  watchFolders: [
    path.join(workspaceRoot, 'node_modules'),
    path.join(workspaceRoot, 'packages/gtk'),
    path.join(workspaceRoot, 'packages/adwaita'),
    path.join(workspaceRoot, 'packages/adwaita-navigation'),
    path.join(workspaceRoot, 'packages/icons'),
    path.join(workspaceRoot, 'packages/router'),
    // The app template, whose app the website's quick start shows.
    path.join(workspaceRoot, 'packages/create-react-native-gtk/template'),
    path.resolve(__dirname, '../screens'),
    path.resolve(__dirname, '../support'),
  ],
  transformer: {unstable_allowRequireContext: true},
};

// React Native's, made to bundle for gtk, with the icons, rather than the
// platform's default, as its screens run the router's routes themselves, from
// directories of their own.
module.exports = mergeConfig(withIcons(withGtk(getDefaultConfig(__dirname))), config);
