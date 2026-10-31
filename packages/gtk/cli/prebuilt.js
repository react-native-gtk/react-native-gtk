/**
 * Finds the prebuilt host, which apps use rather than compiling it.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// The prebuilt host the app has installed for this system, if any. It has
// nothing in it in this repository, where it's only made to publish.
function prebuiltHostDir(root) {
  try {
    const dir = path.dirname(
      require.resolve(
        `@react-native-gtk/host-${process.platform}-${process.arch}/package.json`,
        // A package manager may keep it inside this package.
        {paths: [root, __dirname]},
      ),
    );
    return fs.existsSync(path.join(dir, 'react-native-version.txt'))
      ? dir
      : null;
  } catch {
    return null;
  }
}

// What this system lacks to run a prebuilt host, as its loader says: built
// elsewhere, it needs system libraries at least as new as those it was built
// with, and the libraries it links.
function missingForPrebuiltHost(dir) {
  const linked = childProcess.spawnSync(
    'ldd',
    [path.join(dir, 'release/lib/librngtk.so')],
    {encoding: 'utf8'},
  );
  return `${linked.stdout ?? ''}${linked.stderr ?? ''}`
    .split('\n')
    .filter(line => line.includes('not found'))
    .map(line => line.trim());
}

// The prebuilt host to use here, if there's one that runs.
function usablePrebuiltHostDir(root) {
  const dir = prebuiltHostDir(root);
  return dir != null && missingForPrebuiltHost(dir).length === 0 ? dir : null;
}

module.exports = {
  missingForPrebuiltHost,
  prebuiltHostDir,
  usablePrebuiltHostDir,
};
