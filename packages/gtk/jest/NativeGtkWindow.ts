import {DeviceEventEmitter} from 'react-native';

import type {Spec, WindowState} from '../components/window/NativeGtkWindow';

// The app's window, as a desktop's: active, neither maximized nor full screen,
// until the app changes that, which a test sees in useWindowState. Closing it
// and quitting do nothing but what a test expects of them.
const initialState: WindowState = {maximized: false, fullscreen: false, active: true};
let state = initialState;

function change(changed: Partial<WindowState>) {
  state = {...state, ...changed};
  DeviceEventEmitter.emit('gtkWindowStateDidChange', state);
}

// What @react-native-gtk/jest-preset runs before each test: the window opens
// again.
export function reset() {
  change(initialState);
}

export default {
  getState: () => state,
  setTitle: jest.fn(),
  close: jest.fn(),
  quit: jest.fn(),
  setFullscreen: jest.fn((fullscreen: boolean) => change({fullscreen})),
  maximize: jest.fn(() => change({maximized: true})),
  unmaximize: jest.fn(() => change({maximized: false})),
  minimize: jest.fn(() => change({active: false})),
} as Spec;
