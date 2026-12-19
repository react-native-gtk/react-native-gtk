import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

// An item of the drop-down, in the order its popover lists them.
export type NativeItem = Readonly<{
  // What the drop-down's value names it by.
  value: string;
  // What the drop-down and its popover show, as plain text.
  label: string;
}>;

export type ValueChangeEvent = Readonly<{
  // The value of the item the person chose.
  value: string;
}>;

export interface NativeProps extends ViewProps {
  items?: ReadonlyArray<NativeItem>;
  // The value of the chosen item. With none, or one no item has, the
  // drop-down chooses its first item.
  value?: CodegenTypes.WithDefault<string, ''>;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  // A person chose another item: from the popover, which a click, or Enter
  // or Space while the drop-down has the keyboard focus, opens.
  onValueChange?: CodegenTypes.DirectEventHandler<ValueChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Chooses the item with the value, as the props say, after a person chose
  // another.
  readonly setValue: (viewRef: React.ElementRef<ComponentType>, value: string) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setValue'],
});

// A GtkDropDown of text items. The package's shadow node lays it out at the size
// GTK gives it.
export default codegenNativeComponent<NativeProps>('GtkDropDown', {
  interfaceOnly: true,
}) as ComponentType;
