// What an app's TypeScript makes of `gtk` as a platform, through the gtk
// package's Platform: `pnpm typecheck` compiles it, and fails on what it gets
// wrong.

import {Platform, type PlatformOSType} from '@react-native-gtk/gtk/components';
import {Platform as ReactNativePlatform} from 'react-native';

export const os: PlatformOSType = 'gtk';

// gtk is one of the platforms Platform.OS can be, with its own constants.
export function describe(): string {
  if (Platform.OS === 'gtk') {
    const gtkVersion: string = Platform.constants.gtkVersion;
    const desktop: string | null = Platform.constants.desktop;
    return `GTK ${Platform.Version} (${gtkVersion}) on ${desktop ?? 'a desktop'}`;
  }
  // The other platforms keep their own.
  if (Platform.OS === 'ios') {
    return Platform.constants.interfaceIdiom;
  }
  return Platform.OS;
}

// select takes a gtk key, with a default or without one.
export const padding: number = Platform.select({gtk: 12, default: 16});
export const label: string | undefined = Platform.select({gtk: 'GTK', ios: 'iOS'});

// @ts-expect-error: linux is no platform.
Platform.select({linux: 1, default: 0});

// The same object as React Native's.
export const same: boolean = Platform === ReactNativePlatform;
