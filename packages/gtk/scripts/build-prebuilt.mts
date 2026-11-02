/**
 * Fills a prebuilt host package: compiles the host in Flatpak's GNOME SDK, in a
 * debug and a release build, and adds each, as package-prebuilt.js does. Built
 * there, it runs there, which is where apps build.
 *
 * Usage: node build-prebuilt.mts <package directory>
 */

import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const {runBuilder} = require('../cli/flatpak/build.js');
const {sdkDirManifest} = require('../cli/flatpak/manifest.js');
const {
  BUILDER,
  CMAKE_ARGS,
  SDK_REFS,
  cacheDir,
  flatpakCommand,
  installRefs,
  runFlatpak,
  sdkArgs,
} = require('../cli/flatpak/sdk.js');

const ID = 'org.reactnativegtk.PrebuiltHost';
const NAME = 'prebuilt-host';

const packageDir = path.resolve(process.argv[2]);
const root = path.resolve(import.meta.dirname, '../../..');
const script = path.join(root, 'packages/gtk/host/cmake/package-prebuilt.js');

const flatpak = flatpakCommand();
if (!installRefs(flatpak, [...SDK_REFS, BUILDER])) {
  throw new Error('Building the prebuilt host needs Flatpak, its SDK and flatpak-builder.');
}
// The directory that runs commands in the SDK, made as a development build's.
const sdkDir = cacheDir(NAME);
const manifestPath = path.join(root, 'build', `${NAME}.json`);
fs.mkdirSync(path.dirname(manifestPath), {recursive: true});
fs.writeFileSync(manifestPath, `${JSON.stringify(sdkDirManifest(ID, NAME), null, 2)}\n`);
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
const inSdk = sdkArgs(sdkDir, root, ['--share=network']);

for (const config of ['Debug', 'Release']) {
  const buildDir = path.join(root, 'build', `prebuilt-${config.toLowerCase()}`);
  const steps = [
    [
      'cmake',
      '-S',
      'packages/gtk/host',
      '-B',
      buildDir,
      ...CMAKE_ARGS,
      `-DCMAKE_BUILD_TYPE=${config}`,
      '-DRNGTK_BUILD_PREBUILT=ON',
    ],
    ['cmake', '--build', buildDir, '--target', 'rngtk'],
    ['node', script, buildDir, packageDir],
  ];
  for (const step of steps) {
    if (!runFlatpak(flatpak, [...inSdk, ...step], root)) {
      throw new Error(`${step.join(' ')} failed.`);
    }
  }
}
