/**
 * Fills a prebuilt host package: compiles the host in Flatpak's GNOME SDK, in a
 * debug and a release build, and adds each, as package-prebuilt.js does. Built
 * there, it runs there, which is where apps build.
 *
 * Usage: node build-prebuilt.mts <package directory>
 */

import {createRequire} from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const {
  CMAKE_ARGS,
  SDK_REFS,
  flatpakCommand,
  initBuildDir,
  installRefs,
  runFlatpak,
  sdkArgs,
} = require('../cli/flatpak-tools.js');

const packageDir = path.resolve(process.argv[2]);
const root = path.resolve(import.meta.dirname, '../../..');
const script = path.join(root, 'packages/gtk/cli/package-prebuilt.js');

const flatpak = flatpakCommand();
if (flatpak == null || !installRefs(flatpak, SDK_REFS)) {
  throw new Error('Building the prebuilt host needs Flatpak and its SDK.');
}
const sdkDir = initBuildDir(flatpak, 'prebuilt-host', 'org.reactnativegtk.PrebuiltHost');
const inSdk = sdkArgs(sdkDir, root);
inSdk.splice(1, 0, '--share=network');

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
