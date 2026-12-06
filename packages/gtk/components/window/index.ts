import {useContext, useSyncExternalStore} from 'react';
import {
  AppRegistry,
  DeviceEventEmitter,
  Dimensions,
  RootTagContext,
  type ScaledSize,
} from 'react-native';

import NativeGtkWindow, {type WindowState as NativeWindowState} from './NativeGtkWindow';

// Whether a window is maximized, full screen and active: has the keyboard
// focus.
export type WindowState = {
  maximized: boolean;
  fullscreen: boolean;
  active: boolean;
};

// One of the app's windows.
export type AppWindowHandle = {
  // The title the desktop shows for it, in its switcher and window list. A
  // header bar shows its own.
  setTitle(title: string): void;
  // Closes it, as its close button does. Its component unmounts, unless it
  // is the app's last window: the app then goes to the background, which
  // AppState reports, then ends.
  close(): void;
  setFullscreen(fullscreen: boolean): void;
  maximize(): void;
  unmaximize(): void;
  minimize(): void;
};

// What a window opens with: its component's props, its title, the app's
// without one, and its size, the app's window size without one.
export type AppWindowOptions = {
  initialProps?: object;
  title?: string;
  width?: number;
  height?: number;
};

// Each window's handle, by its root tag, so the same window has the same.
const handles = new Map<number, AppWindowHandle>();

function handleOf(rootTag: number): AppWindowHandle {
  let handle = handles.get(rootTag);
  if (handle == null) {
    handle = {
      setTitle: title => NativeGtkWindow.setTitle(rootTag, title),
      close: () => NativeGtkWindow.close(rootTag),
      setFullscreen: fullscreen => NativeGtkWindow.setFullscreen(rootTag, fullscreen),
      maximize: () => NativeGtkWindow.maximize(rootTag),
      unmaximize: () => NativeGtkWindow.unmaximize(rootTag),
      minimize: () => NativeGtkWindow.minimize(rootTag),
    };
    handles.set(rootTag, handle);
  }
  return handle;
}

// The app's windows.
export const AppWindow = {
  // Opens a window showing `component`, which the app registered with
  // AppRegistry, as its main one. Resolves to the window once it opens.
  async open(component: string, options: AppWindowOptions = {}): Promise<AppWindowHandle> {
    if (!AppRegistry.getAppKeys().includes(component)) {
      throw new Error(`"${component}" is no component the app registered with AppRegistry`);
    }
    return handleOf(await NativeGtkWindow.open(component, options));
  },
  // Ends the app, closing its windows, even while a package would keep it
  // running.
  quit() {
    NativeGtkWindow.quit();
  },
};

// The window of the component that calls it.
export function useAppWindow(): AppWindowHandle {
  return handleOf(useRootTag());
}

function useRootTag(): number {
  return useContext(RootTagContext) as unknown as number;
}

// Each window's state, by its root tag, read as a hook first asks for it,
// then as the host sends it, which it does whenever it changes. A window that
// closes leaves them, and the caches below.
const states = new Map<number, NativeWindowState>();
const listeners = new Set<() => void>();
let listening = false;

function stateOf(rootTag: number): NativeWindowState | null {
  if (!listening) {
    listening = true;
    DeviceEventEmitter.addListener(
      'gtkWindowStateDidChange',
      ({rootTag: changed, state}: {rootTag: number; state: NativeWindowState | null}) => {
        if (state != null) {
          states.set(changed, state);
        } else {
          [states, handles, windowStates, dimensions].forEach(cache => cache.delete(changed));
        }
        listeners.forEach(listener => listener());
      },
    );
  }
  let state = states.get(rootTag);
  if (state == null) {
    state = NativeGtkWindow.getState(rootTag) ?? undefined;
    if (state != null) {
      states.set(rootTag, state);
    }
  }
  return state ?? null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// `value`, or what `cache` had for the window if that is the same, so a hook
// renders again only as what it gives changes.
function kept<T extends object>(cache: Map<number, T>, rootTag: number, value: T): T {
  const last = cache.get(rootTag);
  if (last != null && (Object.keys(value) as (keyof T)[]).every(key => last[key] === value[key])) {
    return last;
  }
  cache.set(rootTag, value);
  return value;
}

const windowStates = new Map<number, WindowState>();
// What a component in no window, or in one that closed, has.
const noWindow: WindowState = {maximized: false, fullscreen: false, active: false};

// The state of the window of the component that calls it, as it changes.
export function useWindowState(): WindowState {
  const rootTag = useRootTag();
  return useSyncExternalStore(subscribe, () => {
    const state = stateOf(rootTag);
    if (state == null) {
      return noWindow;
    }
    const {maximized, fullscreen, active} = state;
    return kept(windowStates, rootTag, {maximized, fullscreen, active});
  });
}

const dimensions = new Map<number, ScaledSize>();

function subscribeWithDimensions(listener: () => void) {
  const unsubscribe = subscribe(listener);
  const subscription = Dimensions.addEventListener('change', listener);
  return () => {
    unsubscribe();
    subscription.remove();
  };
}

// The size and scale of the window of the component that calls it, with the
// desktop's font scale, as they change: React Native's useWindowDimensions
// on gtk, as each window has its own. Dimensions' for a component in no
// window.
export function useWindowDimensions(): ScaledSize {
  const rootTag = useRootTag();
  return useSyncExternalStore(subscribeWithDimensions, () => {
    const state = stateOf(rootTag);
    const window = Dimensions.get('window');
    if (state == null) {
      return window;
    }
    const {width, height, scale} = state;
    return kept(dimensions, rootTag, {width, height, scale, fontScale: window.fontScale});
  });
}
