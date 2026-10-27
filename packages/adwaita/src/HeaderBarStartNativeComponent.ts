import {
  codegenNativeComponent,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {}

// What a header bar packs at its start, after the window's buttons there:
// one view, which lays out its children, sized to them.
export default codegenNativeComponent<NativeProps>(
  'AdwHeaderBarStart',
) as HostComponent<NativeProps>;
