import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /**
   * How the top bars stand out from the content: not at all (`'flat'`), with
   * a shadow (`'raised'`), or with a border (`'raised-border'`).
   */
  topBarStyle?: CodegenTypes.WithDefault<'flat' | 'raised' | 'raised-border', 'flat'>;
  /** How the bottom bars stand out from the content, as `topBarStyle`. */
  bottomBarStyle?: CodegenTypes.WithDefault<'flat' | 'raised' | 'raised-border', 'flat'>;
}

// An AdwToolbarView: its children are its top bars, its content (the
// "content" slot) and its bottom bars, in that order. The package's
// shadow node keeps each a view of its own.
export default codegenNativeComponent<NativeProps>('AdwToolbarView', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
