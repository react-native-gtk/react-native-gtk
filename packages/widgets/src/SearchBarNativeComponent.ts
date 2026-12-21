import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type SearchModeChangeEvent = Readonly<{
  // Whether the bar shows now.
  searchMode: boolean;
}>;

export interface NativeProps extends ViewProps {
  // Whether the bar shows.
  searchMode?: CodegenTypes.WithDefault<boolean, false>;
  // Whether typing in its window, outside a text field, opens it.
  typeToSearch?: CodegenTypes.WithDefault<boolean, true>;
  // A person opened or closed it: typing in its window, or Escape in its
  // entry.
  onSearchModeChange?: CodegenTypes.DirectEventHandler<SearchModeChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Opens or closes it, as the props say, after a person did.
  readonly setSearchMode: (viewRef: React.ElementRef<ComponentType>, searchMode: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setSearchMode'],
});

// A GtkSearchBar: its child is its entry, a GtkSearchBarEntry, which it holds
// in the view's place. The package's shadow node lays it out at the size GTK
// gives it.
export default codegenNativeComponent<NativeProps>('GtkSearchBar', {
  interfaceOnly: true,
}) as ComponentType;
