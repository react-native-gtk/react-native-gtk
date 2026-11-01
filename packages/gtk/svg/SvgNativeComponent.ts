import {
  codegenNativeComponent,
  type CodegenTypes,
  type ColorValue,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The SVG's text, or the name of an icon the host was given.
  source?: CodegenTypes.WithDefault<string, ''>;
  icon?: CodegenTypes.WithDefault<string, ''>;
  // The index of its state, for an SVG that has states.
  svgState?: CodegenTypes.WithDefault<CodegenTypes.Int32, 0>;
  // What it draws in the foreground color with; the text color around it,
  // which follows the theme, without one.
  color?: ColorValue;
}

// A GtkSvgWidget. The host's SvgComponentView has its props.
export default codegenNativeComponent<NativeProps>(
  'GtkSvg',
) as HostComponent<NativeProps>;
