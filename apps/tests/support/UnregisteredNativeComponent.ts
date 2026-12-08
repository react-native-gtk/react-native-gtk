import {codegenNativeComponent, type HostComponent, type ViewProps} from 'react-native';

export interface NativeProps extends ViewProps {}

// A native component no package registers, as a library's that has no GTK
// implementation: its JavaScript has its view config, but the host has no
// view for it.
export default codegenNativeComponent<NativeProps>(
  'RNGtkTestsUnregistered',
) as HostComponent<NativeProps>;
