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

// The repository's build, which builds the driver with the host.
const REPOSITORY_BUILD = path.resolve(import.meta.dirname, '../../../build/host');

/**
 * The driver a build of the repository, `buildDir`, built with the host, as
 * a Debug or a Release build builds it: the one built last, if the build has
 * been both.
 */
export function repositoryDriver(buildDir: string = REPOSITORY_BUILD): string | null {
  const built = ['debug', 'release']
    .map(profile => path.join(buildDir, 'cargo', profile, 'rngtk-driver'))
    .filter(file => fs.existsSync(file));
  return built.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? null;
}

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
  const executable = repositoryDriver() ?? prebuiltDriver();
  if (executable == null) {
    throw new Error(
      `there is no driver: build the host, or install ${PREBUILT_PACKAGE}, filled as its README says`,
    );
  }
  return executable;
}
