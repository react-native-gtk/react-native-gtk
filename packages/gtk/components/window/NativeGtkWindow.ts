import {type TurboModule, TurboModuleRegistry} from 'react-native';

export type WindowState = {
  // As GtkWindow's maximized and fullscreened properties say.
  maximized: boolean;
  fullscreen: boolean;
  // Whether it has the keyboard focus, as GtkWindow's is-active says.
  active: boolean;
};

// The host's GtkWindowModule: the app's window, which sends
// gtkWindowStateDidChange, with its WindowState, as that changes.
export interface Spec extends TurboModule {
  getState(): WindowState;
  setTitle(title: string): void;
  close(): void;
  quit(): void;
  setFullscreen(fullscreen: boolean): void;
  maximize(): void;
  unmaximize(): void;
  minimize(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('GtkWindow');
