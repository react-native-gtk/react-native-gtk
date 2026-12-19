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
   * How it shows the pages: as a sidebar's rows (`'sidebar'`), or as a
   * page's boxed lists (`'page'`), as a collapsed split view's sidebar does.
   */
  mode?: CodegenTypes.WithDefault<'sidebar' | 'page', 'sidebar'>;
  // When the user activated a page's row, which the view stack then shows,
  // even the page it shows already: a collapsed split view then shows its
  // content.
  onActivated?: CodegenTypes.DirectEventHandler<null>;
}

// An AdwViewSwitcherSidebar, which switches a view stack's pages from a
// sidebar, in the sections the pages start. Its children are slots, what it
// shows above the pages ('prefix') and below them ('suffix').
export default codegenNativeComponent<NativeProps>(
  'AdwViewSwitcherSidebar',
) as HostComponent<NativeProps>;
