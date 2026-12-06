import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** The `nativeID` of the view stack it switches. */
  stack: string;
  /**
   * Whether it shows, as when the window is too narrow for a switcher in the
   * header bar.
   */
  reveal?: CodegenTypes.WithDefault<boolean, false>;
}

// An AdwViewSwitcherBar, a bar of buttons that switch a view stack's pages,
// which takes the size GTK gives it, as a toolbar view's bottom bar. The
// package's shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwViewSwitcherBar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
