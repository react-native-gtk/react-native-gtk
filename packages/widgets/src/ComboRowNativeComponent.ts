import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

// An item of the row, in the order the popover lists them.
export type NativeItem = Readonly<{
  // What the row's value names it by.
  value: string;
  // What the row and its popover show, as plain text.
  label: string;
}>;

export type ValueChangeEvent = Readonly<{
  // The value of the item the person chose.
  value: string;
}>;

export interface NativeProps extends ViewProps {
  /** The row's title. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** A line below the title, which wraps. */
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  items?: ReadonlyArray<NativeItem>;
  // The value of the chosen item. With none, or one no item has, the row
  // chooses its first item.
  value?: CodegenTypes.WithDefault<string, ''>;
  /**
   * Whether it shows the chosen item's label as its subtitle, in place of
   * `subtitle`, rather than at its end.
   */
  useSubtitle?: CodegenTypes.WithDefault<boolean, false>;
  /** Whether its popover has a search entry, which filters the items by label. */
  enableSearch?: CodegenTypes.WithDefault<boolean, false>;
  /** Whether a person can't choose, which dims the row. */
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  // A person chose another item: from the popover, which a click, or Enter
  // or Space while the row has the keyboard focus, opens.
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

// An AdwComboRow, a row of a BoxedList that chooses one of its items: its
// children are slots, what it shows before its title ('prefix') and after it
// ('suffix'). The package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwComboRow', {
  interfaceOnly: true,
}) as ComponentType;
