import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // How far along the work is, from 0 to 1, which the host clamps.
  progress?: CodegenTypes.WithDefault<CodegenTypes.Double, 0>;
  // The text it shows above the bar, or none.
  text?: CodegenTypes.WithDefault<string, ''>;
}

// A GtkProgressBar. The package's shadow node measures it as GTK does: as
// tall as the bar, and its text, if it shows one.
export default codegenNativeComponent<NativeProps>('GtkProgressBar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
