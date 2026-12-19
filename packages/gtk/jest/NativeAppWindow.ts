import {DeviceEventEmitter} from 'react-native';

import type {OpenOptions, Spec, WindowState} from '../src/NativeAppWindow';

// The app's windows, as a desktop's: the window a test renders in, 800 by
// 600, as Dimensions has it, active, neither maximized nor full screen, until
// the app changes that, which a test sees in useWindowState, with a title bar
// as the app's app.json says (the preset's environment reads it); and those
// the app opens, each with a root tag of its own, until they close. Closing the
// test's window and quitting do nothing but what a test expects of them.
const initialState: WindowState = {
  maximized: false,
  fullscreen: false,
  active: true,
  width: 800,
  height: 600,
  scale: 1,
  titleBar: (globalThis as {__rngtkWindowTitleBar?: boolean}).__rngtkWindowTitleBar ?? true,
};
let main = initialState;
let opened = new Map<number, WindowState>();
let nextRootTag = 21;

// The window `rootTag` names: one the app opened, or the one a test renders
// in, whatever its root tag.
function stateOf(rootTag: number): WindowState {
  return opened.get(rootTag) ?? main;
}

// As the host sends a window's state, once it opens and as it changes.
function change(rootTag: number, changed: Partial<WindowState>) {
  const state = {...stateOf(rootTag), ...changed};
  if (opened.has(rootTag)) {
    opened.set(rootTag, state);
  } else {
    main = state;
  }
  DeviceEventEmitter.emit('appWindowStateDidChange', {rootTag, state});
}

// As the host sends that a window closed.
function closeOpened(rootTag: number) {
  if (opened.delete(rootTag)) {
    DeviceEventEmitter.emit('appWindowStateDidChange', {rootTag, state: null});
  }
}

// What @react-native-gtk/jest-preset runs before each test: only the
// window the test renders in is open, as it opens.
export function reset() {
  [...opened.keys()].forEach(closeOpened);
  nextRootTag = 21;
  change(0, initialState);
}

export default {
  open: jest.fn(async (_component: string, options: OpenOptions) => {
    const rootTag = nextRootTag;
    nextRootTag += 10;
    opened.set(rootTag, initialState);
    change(rootTag, {
      width: options.width ?? initialState.width,
      height: options.height ?? initialState.height,
      titleBar: options.titleBar ?? initialState.titleBar,
    });
    return rootTag;
  }),
  getState: stateOf,
  setTitle: jest.fn(),
  close: jest.fn(closeOpened),
  quit: jest.fn(),
  setFullscreen: jest.fn((rootTag: number, fullscreen: boolean) => change(rootTag, {fullscreen})),
  maximize: jest.fn((rootTag: number) => change(rootTag, {maximized: true})),
  unmaximize: jest.fn((rootTag: number) => change(rootTag, {maximized: false})),
  minimize: jest.fn((rootTag: number) => change(rootTag, {active: false})),
} as Spec;
