import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

// An item of the menu, or of one of its submenus, in the order they show, as
// MenuButton's.
export type NativeMenuItem = Readonly<{
  label: string;
  section: CodegenTypes.Int32;
  parent: CodegenTypes.Int32;
  disabled: boolean;
  checkable: boolean;
  checked: boolean;
  // Its shortcut, in GTK's syntax, or empty.
  shortcut: string;
}>;

export type SelectEvent = Readonly<{index: CodegenTypes.Int32}>;

export interface NativeProps extends ViewProps {
  items?: ReadonlyArray<NativeMenuItem>;
  // A person chose the item at `index` that has no submenu.
  onSelect?: CodegenTypes.DirectEventHandler<SelectEvent>;
}

// A view with a GtkPopoverMenu of its items, which opens as GTK's context
// menus do.
export default codegenNativeComponent<NativeProps>('GtkContextMenu') as HostComponent<NativeProps>;
