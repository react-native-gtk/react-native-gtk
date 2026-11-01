/**
 * `react-native build-gtk`: builds the app for release as a Flatpak bundle to
 * share, as `build-android` builds an app's package.
 */

'use strict';

const {buildFlatpak} = require('./flatpak/build');

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{manifestOnly?: boolean}} args
 */
async function buildGtk(_argv, ctx, args) {
  await buildFlatpak(ctx, {...args, output: 'bundle'});
}

module.exports = {
  name: 'build-gtk',
  description: 'Builds the app for release as a Flatpak bundle, in build/flatpak.',
  func: buildGtk,
  options: [
    {
      name: '--manifest-only',
      description: 'Writes the manifest, build/flatpak/<application ID>.json, and stops',
    },
  ],
};
