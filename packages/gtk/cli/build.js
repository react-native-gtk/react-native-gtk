/**
 * `react-native build-gtk`: builds the app for release as a Flatpak bundle to
 * share, as `build-android` builds an app's package.
 */

'use strict';

const {buildFlatpak} = require('./flatpak');

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{fromSource?: boolean, manifestOnly?: boolean}} args
 */
function buildGtk(_argv, ctx, args) {
  if (!buildFlatpak(ctx, {...args, output: 'bundle'})) {
    process.exitCode = 1;
  }
}

module.exports = {
  name: 'build-gtk',
  description: 'Builds the app for release as a Flatpak bundle, in build/flatpak.',
  func: buildGtk,
  options: [
    {
      name: '--from-source',
      description: 'Compiles the host, as Flathub requires, rather than use the prebuilt one',
    },
    {
      name: '--manifest-only',
      description: 'Writes the manifest, build/flatpak/<application ID>.json, and stops',
    },
  ],
};
