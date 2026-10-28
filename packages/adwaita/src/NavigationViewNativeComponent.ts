import {
  codegenNativeComponent,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {}

// An AdwNavigationView: its children, NavigationPages, are its navigation
// stack, the last the page it shows.
export default codegenNativeComponent<NativeProps>(
  'AdwNavigationView',
) as HostComponent<NativeProps>;
