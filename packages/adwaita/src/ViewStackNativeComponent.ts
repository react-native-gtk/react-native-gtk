import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type VisiblePageChangeEvent = Readonly<{
  // The name of the page the user switched to.
  name: string;
}>;

export interface NativeProps extends ViewProps {
  /**
   * The name of the page it shows, or none for the first page, as when no
   * page has the name.
   */
  visiblePage?: CodegenTypes.WithDefault<string, ''>;
  // When the user switched to another page, from a switcher.
  onVisiblePageChange?: CodegenTypes.DirectEventHandler<VisiblePageChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Shows the page, as the props say, after the user switched to another.
  readonly setVisiblePage: (viewRef: React.ElementRef<ComponentType>, name: string) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setVisiblePage'],
});

// An AdwViewStack: its children, ViewStackPages, of which it shows one, which
// switchers that name it by its nativeID switch between.
export default codegenNativeComponent<NativeProps>('AdwViewStack') as ComponentType;
