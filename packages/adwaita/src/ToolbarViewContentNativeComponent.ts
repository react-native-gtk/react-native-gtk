import {
  codegenNativeComponent,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {}

// The content of a toolbar view, which takes the size GTK gives it, between
// the bars. The package's shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwToolbarViewContent', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
