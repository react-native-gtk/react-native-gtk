import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** Its title, or the window's title when empty. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** A line below the title. */
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  /**
   * Whether it shows the window's buttons the desktop places at its start,
   * such as close.
   */
  showStartTitleButtons?: CodegenTypes.WithDefault<boolean, true>;
  /**
   * Whether it shows the window's buttons the desktop places at its end, such
   * as close.
   */
  showEndTitleButtons?: CodegenTypes.WithDefault<boolean, true>;
}

// An AdwHeaderBar, the bar at the top of a GNOME app's window, as tall as
// libadwaita makes it: its children are slots, what it packs at its start
// ('start') and end ('end'), and its title widget ('title').
// The package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwHeaderBar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
