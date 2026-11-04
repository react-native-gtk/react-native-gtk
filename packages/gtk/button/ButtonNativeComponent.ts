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
  // A button style of the theme: suggested, destructive or flat.
  appearance?: CodegenTypes.WithDefault<string, ''>;
  // A shape of the theme, with any appearance: pill or circular.
  shape?: CodegenTypes.WithDefault<string, ''>;
  // What it fills the button with; the theme's color without one.
  color?: ColorValue;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  onPress?: CodegenTypes.DirectEventHandler<{}>;
}

// A GtkButton. The host's ButtonComponentView has its props.
export default codegenNativeComponent<NativeProps>('GtkButton') as HostComponent<NativeProps>;
