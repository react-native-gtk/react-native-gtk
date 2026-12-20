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
  /**
   * Whether the content goes on under the top bars, to the window's top
   * edge, with the bars over it, as a design of the app's own fills the
   * window. A flat header bar is clear there, so the content shows through.
   */
  extendContentToTopEdge?: CodegenTypes.WithDefault<boolean, false>;
  /**
   * Whether the content goes on under the bottom bars, to the window's
   * bottom edge, with the bars over it, as `extendContentToTopEdge` does
   * under the top bars.
   */
  extendContentToBottomEdge?: CodegenTypes.WithDefault<boolean, false>;
  /**
   * Whether the top bars show. Changed, they slide in or out, as a full
   * screen image or video hides them. Hidden, they leave their space to the
   * content, which stays where it is if it extends to the top edge.
   */
  revealTopBars?: CodegenTypes.WithDefault<boolean, true>;
  /** Whether the bottom bars show, as `revealTopBars`. */
  revealBottomBars?: CodegenTypes.WithDefault<boolean, true>;
}

// An AdwToolbarView: its children are its top bars, its content (the
// "content" slot) and its bottom bars, in that order. The package's
// shadow node keeps each a view of its own.
export default codegenNativeComponent<NativeProps>('AdwToolbarView', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
