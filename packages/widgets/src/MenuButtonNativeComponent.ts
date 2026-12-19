import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

// An item of the menu, or of one of its submenus, in the order they show.
export type NativeMenuItem = Readonly<{
  label: string;
  // Its menu's section, from 0: items of the same menu in different
  // sections are separated.
  section: CodegenTypes.Int32;
  // The index of the item whose submenu holds it, or -1 for the menu's own.
  parent: CodegenTypes.Int32;
  disabled: boolean;
  // Whether it shows a check mark, and whether the mark is checked.
  checkable: boolean;
  checked: boolean;
  // Its shortcut, in GTK's syntax, or empty.
  shortcut: string;
}>;

export type SelectEvent = Readonly<{index: CodegenTypes.Int32}>;

export interface NativeProps extends ViewProps {
  title?: CodegenTypes.WithDefault<string, ''>;
  // The name of an icon in the icon theme.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  // Whether it is the window's main menu, which F10 opens.
  primary?: CodegenTypes.WithDefault<boolean, false>;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  items?: ReadonlyArray<NativeMenuItem>;
  // A person chose the item at `index` that has no submenu.
  onSelect?: CodegenTypes.DirectEventHandler<SelectEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Closes the popover of its slot.
  readonly closePopover: (viewRef: React.ElementRef<ComponentType>) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['closePopover'],
});

// A GtkMenuButton, with a GtkPopoverMenu of its items, or a popover of its
// one slot ('popover'). The package's shadow node lays it out at the size GTK
// gives it.
export default codegenNativeComponent<NativeProps>('GtkMenuButton', {
  interfaceOnly: true,
}) as ComponentType;
