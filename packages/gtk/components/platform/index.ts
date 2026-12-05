import {
  Platform as ReactNativePlatform,
  type PlatformOSType as ReactNativePlatformOSType,
} from 'react-native';

// React Native's `Platform`, typed with gtk among its platforms, which React
// Native's own types don't know: `Platform.OS === 'gtk'` narrows it to gtk's,
// and `select` takes a `gtk` key. The same object as `react-native`'s.

export type PlatformOSType = ReactNativePlatformOSType | 'gtk';

type OptionalPlatformSelectSpec<T> = {[key in PlatformOSType]?: T};

export type PlatformSelectSpec<T> =
  | (Omit<OptionalPlatformSelectSpec<T>, 'default'> & {default: T})
  | OptionalPlatformSelectSpec<T>;

type PlatformSelect = {
  select: <T>(spec: PlatformSelectSpec<T>) => T;
};

type GtkPlatform = PlatformSelect & {
  OS: 'gtk';
  // The version of GTK the app runs with, such as '4.24.1'.
  readonly Version: string;
  readonly constants: {
    isTesting: boolean;
    reactNativeVersion: {
      major: number;
      minor: number;
      patch: number;
      prerelease: string | null;
    };
    // The version of GTK the app runs with.
    gtkVersion: string;
    // The operating system's name and version, from its os-release: the
    // system's, also in a Flatpak. The version is null on a system without
    // one, such as a rolling release.
    systemName: string;
    osVersion: string | null;
    // The desktop, as XDG_CURRENT_DESKTOP names it, such as 'GNOME', or null.
    desktop: string | null;
    // Whether the app runs in a Flatpak sandbox.
    isFlatpak: boolean;
  };
  readonly isTesting: boolean;
  readonly isDisableAnimations: boolean;
};

// React Native's platforms, whose select takes a `gtk` key too.
type WithGtkSelect<P> = P extends unknown ? Omit<P, 'select'> & PlatformSelect : never;

export const Platform = ReactNativePlatform as
  | GtkPlatform
  | WithGtkSelect<typeof ReactNativePlatform>;
