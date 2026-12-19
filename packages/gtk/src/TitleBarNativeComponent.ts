import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // Whether the window's title bar hides while the view shows.
  hidden?: CodegenTypes.WithDefault<boolean, false>;
}

// A view that asks its window's title bar to hide, or to show, while it shows.
export default codegenNativeComponent<NativeProps>('GtkTitleBar') as HostComponent<NativeProps>;
