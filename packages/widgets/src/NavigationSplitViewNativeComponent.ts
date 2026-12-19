import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ShowContentChangeEvent = Readonly<{
  // Whether it shows the content now, rather than the sidebar.
  showContent: boolean;
}>;

export interface NativeProps extends ViewProps {
  /**
   * Whether it shows one page at a time, the sidebar or the content, as
   * narrow windows do, rather than both side by side.
   */
  collapsed?: CodegenTypes.WithDefault<boolean, false>;
  /** Whether it shows the content rather than the sidebar while collapsed. */
  showContent?: CodegenTypes.WithDefault<boolean, false>;
  /**
   * The sidebar's least width beside the content, in sp. Without one,
   * libadwaita's.
   */
  minSidebarWidth?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
  /**
   * The sidebar's greatest width beside the content, in sp. Without one,
   * libadwaita's.
   */
  maxSidebarWidth?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
  /**
   * The share of the split view's width the sidebar takes beside the
   * content, between its least and greatest widths. Without one,
   * libadwaita's. A wider sidebar needs a wider window before the content
   * fits beside it, so collapse the split view below a width that leaves the
   * content room.
   */
  sidebarWidthFraction?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
  // When the user went from the content back to the sidebar while
  // collapsed: from the content's header bar's back button, a swipe,
  // Escape, Alt+Left or the mouse's back button.
  onShowContentChange?: CodegenTypes.DirectEventHandler<ShowContentChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Shows the page the props say, after the user went to the other.
  readonly setShowContent: (viewRef: React.ElementRef<ComponentType>, showContent: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setShowContent'],
});

// An AdwNavigationSplitView: its children, two NavigationPages, are its
// sidebar and its content.
export default codegenNativeComponent<NativeProps>('AdwNavigationSplitView') as ComponentType;
