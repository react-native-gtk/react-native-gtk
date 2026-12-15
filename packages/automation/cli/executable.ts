/**
 * Finds the automation tool's executable: the repository's build's, where it runs, or
 * the one prebuilt in GNOME's Flatpak SDK, which runs there, as an app's
 * sessions do, and on a system as new, as an app's without Flatpak do
 * (@react-native-gtk/automation-linux-x64).
 */

import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

/** The package the automation tool is prebuilt in, for x86_64 Linux. */
export const PREBUILT_PACKAGE = '@react-native-gtk/automation-linux-x64';

// The repository's build, which builds the automation tool with the host.
const REPOSITORY_BUILD = path.resolve(import.meta.dirname, '../../../build/host');

/**
 * The automation tool a build of the repository, `buildDir`, built with the host, as
 * a Debug or a Release build builds it: the one built last, if the build has
 * been both.
 */
export function repositoryAutomation(buildDir: string = REPOSITORY_BUILD): string | null {
  const built = ['debug', 'release']
    .map(profile => path.join(buildDir, 'cargo', profile, 'rngtk-automation'))
    .filter(file => fs.existsSync(file));
  return built.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? null;
}

/** The automation tool prebuilt in the SDK, if its package is installed and filled. */
export function prebuiltAutomation(): string | null {
  try {
    const manifest = fileURLToPath(import.meta.resolve(`${PREBUILT_PACKAGE}/package.json`));
    const executable = path.join(path.dirname(manifest), 'rngtk-automation');
    return fs.existsSync(executable) ? executable : null;
  } catch {
    return null;
  }
}

/** The automation tool to run here: the repository's build's, or the prebuilt one. */
export function automationExecutable(): string {
  const executable = repositoryAutomation() ?? prebuiltAutomation();
  if (executable == null) {
    throw new Error(
      `there is no automation tool: build the host, or install ${PREBUILT_PACKAGE}, filled as its README says`,
    );
  }
  return executable;
}
