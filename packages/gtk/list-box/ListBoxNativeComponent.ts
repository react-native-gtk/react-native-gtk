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
  appearance?: CodegenTypes.WithDefault<string, ''>;
  // none, single or browse, as GtkSelectionMode's.
  selectionMode?: CodegenTypes.WithDefault<string, 'single'>;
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

// A GtkListBox. The host's ListBoxComponentView has its props.
export default codegenNativeComponent<NativeProps>('GtkListBox') as ComponentType;
