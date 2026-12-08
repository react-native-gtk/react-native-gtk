/**
 * @flow strict
 * @format
 */

import type {TurboModule} from '../TurboModule/RCTExport';

import * as TurboModuleRegistry from '../TurboModule/TurboModuleRegistry';

export type ReactNativeVersionGtk = {
  major: number,
  minor: number,
  patch: number,
  prerelease: ?string,
};

// What Platform.gtk.js reads of the host and the system it runs on, as
// Android's and iOS's PlatformConstants give theirs.
export type PlatformConstantsGtk = {
  isTesting: boolean,
  reactNativeVersion: ReactNativeVersionGtk,
  // The version of GTK the app runs with, such as '4.24.1'.
  gtkVersion: string,
  // The operating system's name and version, from its os-release: the
  // system's, also in a Flatpak, not the runtime's. The version is null on
  // a system without one, such as a rolling release.
  systemName: string,
  osVersion: ?string,
  // The desktop, as XDG_CURRENT_DESKTOP names it, such as 'GNOME', or null.
  desktop: ?string,
  // Whether the app runs in a Flatpak sandbox.
  isFlatpak: boolean,
};

export interface Spec extends TurboModule {
  +getConstants: () => PlatformConstantsGtk;
}

export default (TurboModuleRegistry.getEnforcing<Spec>(
  'PlatformConstants',
): Spec);
