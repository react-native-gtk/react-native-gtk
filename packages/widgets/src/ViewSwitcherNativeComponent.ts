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
   * How it shows the pages: their icons above their titles (`'narrow'`), or
   * beside them (`'wide'`), as in a header bar.
   */
  policy?: CodegenTypes.WithDefault<'narrow' | 'wide', 'narrow'>;
}

// An AdwViewSwitcher, a row of buttons that switch a view stack's pages,
// which takes the size GTK gives it, as a header bar's title widget. The
// package's shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwViewSwitcher', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
