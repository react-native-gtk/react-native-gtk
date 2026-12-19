import {type TurboModule, TurboModuleRegistry} from 'react-native';

export type WindowState = {
  // As GtkWindow's maximized and fullscreened properties say.
  maximized: boolean;
  fullscreen: boolean;
  // Whether it has the keyboard focus, as GtkWindow's is-active says.
  active: boolean;
  // Its size, in logical pixels, and its scale, as Dimensions reports the
  // active window's.
  width: number;
  height: number;
  scale: number;
  // Whether it has a title bar, which it has or not from when it opens.
  titleBar: boolean;
};

export type OpenOptions = {
  initialProps?: Object;
  title?: string;
  width?: number;
  height?: number;
  titleBar?: boolean;
};

// The host's AppWindowModule: the app's windows, by their root tags, which
// sends appWindowStateDidChange, with a window's root tag and WindowState, as
// that changes, or null once the window closes.
export interface Spec extends TurboModule {
  // Opens a window showing `component`, which the app registered with
  // AppRegistry: its root tag.
  open(component: string, options: OpenOptions): Promise<number>;
  // Null for a root tag no window has.
  getState(rootTag: number): WindowState | null;
  setTitle(rootTag: number, title: string): void;
  close(rootTag: number): void;
  quit(): void;
  setFullscreen(rootTag: number, fullscreen: boolean): void;
  maximize(rootTag: number): void;
  unmaximize(rootTag: number): void;
  minimize(rootTag: number): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AppWindow');
