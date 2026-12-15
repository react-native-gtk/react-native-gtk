/**
 * `react-native build-gtk`: builds the app for release as a Flatpak bundle to
 * share, as `build-android` builds an app's package. Without Flatpak, it
 * builds it with the system's libraries, and installs it into a directory, as
 * a distribution's package would in /usr.
 */

'use strict';

const path = require('node:path');

const {appProject, usesFlatpak} = require('./config');
const {fail} = require('./fail');
const {buildFlatpak} = require('./flatpak/build');
const {INSTALL_PREFIX, buildWithSystem} = require('./system');

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{manifestOnly?: boolean}} args
 */
async function buildGtk(_argv, ctx, args) {
  const project = appProject(ctx);
  if (usesFlatpak(project)) {
    await buildFlatpak(ctx, {...args, output: 'bundle'});
    return;
  }
  if (args.manifestOnly) {
    fail("The app has no Flatpak manifest, as app.json's gtk.flatpak is false.");
  }
  const installDir = path.join(ctx.root, 'build/system/install');
  await buildWithSystem(ctx, project, {release: true, installDir});
  console.log(
    `Installed the app in ${path.relative(ctx.root, installDir)}, as in ${INSTALL_PREFIX}.`,
  );
}

module.exports = {
  name: 'build-gtk',
  description:
    "Builds the app for release as a Flatpak bundle, in build/flatpak, or without Flatpak (app.json's gtk.flatpak is false), installs it in build/system/install.",
  func: buildGtk,
  options: [
    {
      name: '--manifest-only',
      description: 'Writes the manifest, build/flatpak/<application ID>.json, and stops',
    },
  ],
};
