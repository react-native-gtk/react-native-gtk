/**
 * Fills the prebuilt driver's package (packages/driver-linux-x64): compiles
 * the driver in Flatpak's GNOME SDK, with the Freedesktop SDK's Rust, in a
 * release build. Built there, it runs there, where `drive-gtk` runs an app's
 * session, in its development build's sandbox.
 *
 * Usage: node build-prebuilt.mts [package directory]
 */

import fs from 'node:fs';
import path from 'node:path';

import {runBuilder} from '../../gtk/cli/flatpak/build.js';
import {sdkDirManifest} from '../../gtk/cli/flatpak/manifest.js';
import {
  BUILDER,
  SDK_REFS,
  cacheDir,
  flatpakCommand,
  installRefs,
  runFlatpak,
  sdkArgs,
} from '../../gtk/cli/flatpak/sdk.js';

const ID = 'org.reactnativegtk.PrebuiltDriver';
const NAME = 'prebuilt-driver';
// The Freedesktop SDK's Rust, the release the GNOME SDK is built on has.
const RUST = 'org.freedesktop.Sdk.Extension.rust-stable';
const RUST_PATH = '/usr/lib/sdk/rust-stable/bin';

const root = path.resolve(import.meta.dirname, '../../..');
const packageDir = path.resolve(process.argv[2] ?? path.join(root, 'packages/driver-linux-x64'));
const flatpak = flatpakCommand();
const freedesktopVersion = SDK_REFS.find(ref =>
  ref.startsWith('org.freedesktop.Sdk.Extension'),
)?.split('//')[1];
if (!installRefs(flatpak, [...SDK_REFS, `${RUST}//${freedesktopVersion}`, BUILDER])) {
  throw new Error(
    'Building the prebuilt driver needs Flatpak, its SDK, its Rust and flatpak-builder.',
  );
}
// The directory that runs commands in the SDK, with Rust.
const sdkDir = cacheDir(NAME);
const manifest = sdkDirManifest(ID, NAME);
manifest['sdk-extensions'] = [...manifest['sdk-extensions'], RUST];
const manifestPath = path.join(root, 'build', `${NAME}.json`);
fs.mkdirSync(path.dirname(manifestPath), {recursive: true});
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
const ready = await runBuilder(
  flatpak,
  {applicationId: ID},
  [
    '--force-clean',
    `--state-dir=${cacheDir(`${NAME}-state`)}`,
    `--stop-at=${NAME}`,
    sdkDir,
    manifestPath,
  ],
  root,
);
if (!ready) {
  throw new Error('Setting up the SDK failed: see above.');
}
const targetDir = path.join(root, 'build/prebuilt-driver');
const built = runFlatpak(
  flatpak,
  [
    ...sdkArgs(sdkDir, root, [
      '--share=network',
      `--env=CARGO_HOME=${cacheDir('cargo')}`,
      `--filesystem=${cacheDir('cargo')}`,
    ]),
    'sh',
    '-c',
    `PATH=${RUST_PATH}:$PATH exec cargo build --release --locked --manifest-path packages/driver/Cargo.toml --target-dir ${targetDir}`,
  ],
  root,
);
if (!built) {
  throw new Error('Building the driver failed: see above.');
}
fs.copyFileSync(
  path.join(targetDir, 'release/rngtk-driver'),
  path.join(packageDir, 'rngtk-driver'),
);
fs.chmodSync(path.join(packageDir, 'rngtk-driver'), 0o755);
console.log(`The prebuilt driver: ${path.join(packageDir, 'rngtk-driver')}`);
