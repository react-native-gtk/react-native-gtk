import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // A style class of the theme for lists: navigation-sidebar or rich-list,
  // or boxed-list, which libadwaita adds.
  appearance?: CodegenTypes.WithDefault<
    'none' | 'navigation-sidebar' | 'rich-list' | 'boxed-list',
    'none'
  >;
  // As GtkSelectionMode's.
  selectionMode?: CodegenTypes.WithDefault<'none' | 'single' | 'browse', 'single'>;
  // A person left no row selected.
  onUnselect?: CodegenTypes.DirectEventHandler<null>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Selects the rows their props select, and only those, after a person
  // selected another.
  readonly applySelection: (viewRef: React.ElementRef<ComponentType>) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['applySelection'],
});

// A GtkListBox. The package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('GtkListBox', {
  interfaceOnly: true,
}) as ComponentType;
