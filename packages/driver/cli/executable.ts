/**
 * Finds the driver's executable: the repository's build's, where it runs, or
 * the one prebuilt in GNOME's Flatpak SDK, which runs there, as an app's
 * sessions do (@react-native-gtk/driver-linux-x64).
 */

import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

/** The package the driver is prebuilt in, for x86_64 Linux. */
export const PREBUILT_PACKAGE = '@react-native-gtk/driver-linux-x64';

// The repository's build, which builds the driver with the host, as Debug or
// Release builds it.
const REPOSITORY_BUILDS = ['debug', 'release'].map(profile =>
  path.resolve(import.meta.dirname, '../../../build/host/cargo', profile, 'rngtk-driver'),
);

/** The driver prebuilt in the SDK, if its package is installed and filled. */
export function prebuiltDriver(): string | null {
  try {
    const manifest = fileURLToPath(import.meta.resolve(`${PREBUILT_PACKAGE}/package.json`));
    const executable = path.join(path.dirname(manifest), 'rngtk-driver');
    return fs.existsSync(executable) ? executable : null;
  } catch {
    return null;
  }
}

/** The driver to run here: the repository's build's, or the prebuilt one. */
export function driverExecutable(): string {
  const executable = REPOSITORY_BUILDS.find(file => fs.existsSync(file)) ?? prebuiltDriver();
  if (executable == null) {
    throw new Error(
      `there is no driver: build the host, or install ${PREBUILT_PACKAGE}, filled as its README says`,
    );
  }
  return executable;
}
