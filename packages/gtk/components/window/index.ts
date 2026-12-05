import {useSyncExternalStore} from 'react';
import {DeviceEventEmitter} from 'react-native';

import NativeGtkWindow, {type WindowState} from './NativeGtkWindow';

export type {WindowState} from './NativeGtkWindow';

// The app's window.
export const AppWindow = {
  // The title the desktop shows for it, in its switcher and window list. A
  // header bar shows its own.
  setTitle(title: string) {
    NativeGtkWindow.setTitle(title);
  },
  // Closes it, as its close button does: the app goes to the background,
  // which AppState reports, then ends.
  close() {
    NativeGtkWindow.close();
  },
  // Ends the app, as closing its window does, even while a package would
  // keep it running.
  quit() {
    NativeGtkWindow.quit();
  },
  setFullscreen(fullscreen: boolean) {
    NativeGtkWindow.setFullscreen(fullscreen);
  },
  maximize() {
    NativeGtkWindow.maximize();
  },
  unmaximize() {
    NativeGtkWindow.unmaximize();
  },
  minimize() {
    NativeGtkWindow.minimize();
  },
};

// The window's state, read as a hook first asks for it, then as the host
// sends it, which it does whenever it changes.
let state: WindowState | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): WindowState {
  if (state == null) {
    state = NativeGtkWindow.getState();
    DeviceEventEmitter.addListener('gtkWindowStateDidChange', (changed: WindowState) => {
      state = changed;
      listeners.forEach(listener => listener());
    });
  }
  return state;
}

// Whether the window is maximized, full screen and active, as it changes.
export function useWindowState(): WindowState {
  return useSyncExternalStore(subscribe, getSnapshot);
}
