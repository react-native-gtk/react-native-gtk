import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The title, or the window's title when empty.
  title?: CodegenTypes.WithDefault<string, ''>;
  // A line below the title.
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  // Whether it shows the window's buttons on its start and end, such as
  // close, as the desktop's settings place them.
  showStartTitleButtons?: CodegenTypes.WithDefault<boolean, true>;
  showEndTitleButtons?: CodegenTypes.WithDefault<boolean, true>;
}

// An AdwHeaderBar, the bar at the top of a GNOME app's window, as tall as
// libadwaita makes it: its children are what it packs at its start and end
// (a HeaderBarStart and a HeaderBarEnd), and any other, its title widget.
// The package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwHeaderBar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
