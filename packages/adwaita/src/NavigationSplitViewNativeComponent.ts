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
  // Whether it shows one page at a time, the sidebar or the content, as
  // narrow windows do, rather than both side by side.
  collapsed?: CodegenTypes.WithDefault<boolean, false>;
  // Whether it shows the content rather than the sidebar while collapsed.
  showContent?: CodegenTypes.WithDefault<boolean, false>;
  // The sidebar's width beside the content: sidebarWidthFraction of the
  // split view's width, between minSidebarWidth and maxSidebarWidth, in sp.
  // Unset, or 0, each is libadwaita's own.
  minSidebarWidth?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
  maxSidebarWidth?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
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
