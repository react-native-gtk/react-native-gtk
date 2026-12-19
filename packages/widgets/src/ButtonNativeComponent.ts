import {
  codegenNativeComponent,
  type CodegenTypes,
  type ColorValue,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  title?: CodegenTypes.WithDefault<string, ''>;
  // The name of an icon in the icon theme.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  // A button style of the theme.
  appearance?: CodegenTypes.WithDefault<'none' | 'suggested' | 'destructive' | 'flat', 'none'>;
  // A shape of the theme, with any appearance.
  shape?: CodegenTypes.WithDefault<'none' | 'pill' | 'circular', 'none'>;
  // What it fills the button with; the theme's color without one.
  color?: ColorValue;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  onPress?: CodegenTypes.DirectEventHandler<{}>;
}

// A GtkButton. The package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('GtkButton', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
