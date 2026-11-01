/**
 * Finds the prebuilt host, which apps use rather than compiling it. It's built
 * in Flatpak's GNOME SDK, and runs there.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PREBUILT_HOST_PACKAGE = `@react-native-gtk/host-${process.platform}-${process.arch}`;

// The prebuilt host the app has installed for this system, if any. It has
// nothing in it in this repository, where it's only made to publish.
function prebuiltHostDir(root) {
  try {
    const dir = path.dirname(
      require.resolve(`${PREBUILT_HOST_PACKAGE}/package.json`, {
        // A package manager may keep it inside this package.
        paths: [root, __dirname],
      }),
    );
    return fs.existsSync(path.join(dir, 'react-native-version.txt'))
      ? dir
      : null;
  } catch {
    return null;
  }
}

module.exports = {PREBUILT_HOST_PACKAGE, prebuiltHostDir};
