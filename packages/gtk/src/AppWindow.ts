import {useContext, useSyncExternalStore} from 'react';
import {
  AppRegistry,
  DeviceEventEmitter,
  Dimensions,
  RootTagContext,
  type ScaledSize,
} from 'react-native';

import NativeAppWindow, {type WindowState as NativeWindowState} from './NativeAppWindow';

/** A window's state, which {@link useWindowState} gives. */
export type WindowState = {
  /** Whether it's maximized. */
  maximized: boolean;
  /** Whether it's full screen. */
  fullscreen: boolean;
  /** Whether it's active: whether it has the keyboard focus. */
  active: boolean;
  /**
   * Whether it has a title bar, with its title and the window's controls,
   * above the app: `app.json`'s `gtk.window.titleBar`, or what
   * {@link AppWindow.open} opened it with. It has one or not from when it
   * opens, and hides it in full screen.
   */
  titleBar: boolean;
};

/**
 * One of the app's windows, which {@link useAppWindow} and
 * {@link AppWindow.open} give.
 */
export type AppWindowHandle = {
  /**
   * Sets the title the desktop shows for it, in its switcher and window
   * list. A header bar shows its own.
   */
  setTitle(title: string): void;
  /**
   * Closes it, as its close button does. The app goes on with its other
   * windows; once the last closes, the app goes to the background, which
   * `AppState` reports, then ends.
   */
  close(): void;
  /** Makes it full screen, as a video player does, or not. */
  setFullscreen(fullscreen: boolean): void;
  /** Maximizes it, as the desktop's window controls do. */
  maximize(): void;
  /** Gives it back the size it had before it was maximized. */
  unmaximize(): void;
  /** Minimizes it, as the desktop's window controls do. */
  minimize(): void;
};

/** What {@link AppWindow.open} opens a window with. */
export type AppWindowOptions = {
  /** Its component's props. */
  initialProps?: object;
  /** Its title. Without one, the app's. */
  title?: string;
  /** Its width. Without one, the app's window's. */
  width?: number;
  /** Its height. Without one, the app's window's. */
  height?: number;
  /**
   * Whether it has a title bar, with its title and the window's controls,
   * above its content. Without one, as the app's `gtk.window.titleBar` says.
   */
  titleBar?: boolean;
};

// Each window's handle, by its root tag, so the same window has the same.
const handles = new Map<number, AppWindowHandle>();

function handleOf(rootTag: number): AppWindowHandle {
  let handle = handles.get(rootTag);
  if (handle == null) {
    handle = {
      setTitle: title => NativeAppWindow.setTitle(rootTag, title),
      close: () => NativeAppWindow.close(rootTag),
      setFullscreen: fullscreen => NativeAppWindow.setFullscreen(rootTag, fullscreen),
      maximize: () => NativeAppWindow.maximize(rootTag),
      unmaximize: () => NativeAppWindow.unmaximize(rootTag),
      minimize: () => NativeAppWindow.minimize(rootTag),
    };
    handles.set(rootTag, handle);
  }
  return handle;
}

/**
 * The app's windows. An app has one, its main component's, and can open more,
 * each with a root component of its own, as GNOME's apps open a document or a
 * conversation in a window of its own. A dialog is no window: `Modal` and
 * `Alert` show over the window they're called from.
 *
 * GNOME Shell offers New Window in an app's menu when its `app.json` names
 * the component it opens, as [`gtk.newWindow`](/reference/app-json/#its-window).
 *
 * `useWindowDimensions` gives the size and scale of the window a component
 * shows in. `Dimensions` and `PixelRatio`, which have no window, report the
 * active one: the window with the keyboard focus, or the one that last had
 * it. `AppState` is `active` while one of the app's windows has the focus,
 * `inactive` while one shows without it, and `background` once none shows.
 *
 * @example
 * ```tsx
 * AppRegistry.registerComponent('Conversation', () => Conversation);
 *
 * await AppWindow.open('Conversation', {initialProps: {id}, title: name, width: 480, height: 640});
 * ```
 */
export const AppWindow = {
  /**
   * Opens a window showing `component`, as its main component.
   *
   * @param component The name the app registered the component with, in
   *   `AppRegistry`.
   * @param options What the window opens with.
   * @returns The window, once it opens.
   */
  async open(component: string, options: AppWindowOptions = {}): Promise<AppWindowHandle> {
    if (!AppRegistry.getAppKeys().includes(component)) {
      throw new Error(`"${component}" is no component the app registered with AppRegistry`);
    }
    return handleOf(await NativeAppWindow.open(component, options));
  },
  /**
   * Ends the app, closing its windows, even while a package would keep it
   * running.
   */
  quit() {
    NativeAppWindow.quit();
  },
};

/**
 * The window the component shows in.
 *
 * @example
 * ```tsx
 * function FullscreenButton() {
 *   const window = useAppWindow();
 *   const {fullscreen} = useWindowState();
 *   return (
 *     <Button
 *       title={fullscreen ? 'Leave Fullscreen' : 'Fullscreen'}
 *       onPress={() => window.setFullscreen(!fullscreen)}
 *     />
 *   );
 * }
 * ```
 */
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
      'appWindowStateDidChange',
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
    state = NativeAppWindow.getState(rootTag) ?? undefined;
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
const noWindow: WindowState = {
  maximized: false,
  fullscreen: false,
  active: false,
  titleBar: false,
};

/**
 * The state of the window the component shows in, which renders it again as
 * the state changes.
 */
export function useWindowState(): WindowState {
  const rootTag = useRootTag();
  return useSyncExternalStore(subscribe, () => {
    const state = stateOf(rootTag);
    if (state == null) {
      return noWindow;
    }
    const {maximized, fullscreen, active, titleBar} = state;
    return kept(windowStates, rootTag, {maximized, fullscreen, active, titleBar});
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
