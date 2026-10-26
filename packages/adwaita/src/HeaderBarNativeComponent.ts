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
// libadwaita makes it. The package's shadow node measures it.
export default codegenNativeComponent<NativeProps>('AdwHeaderBar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
