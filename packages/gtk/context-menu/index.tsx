import type {ViewProps} from 'react-native';

import {flattenMenu, type MenuSection} from '../menu/Menu';
import GtkContextMenu from './ContextMenuNativeComponent';

export type {MenuItem, MenuSection} from '../menu/Menu';

export type ContextMenuProps = ViewProps & {
  // The menu's sections, in order. Without items, it opens no menu.
  menu: MenuSection[];
};

// A view, laid out as any, whose `menu` opens as GTK's context menus do: at the
// pointer, on a right click or a long press of a finger, and over the view, on
// the Menu key or Shift+F10 while the focus is in it. What a widget in it
// handles itself, as a TextInput does its own menu, stays the widget's.
export function ContextMenu({menu, ...props}: ContextMenuProps) {
  const {items, handlers} = flattenMenu(menu);
  return (
    <GtkContextMenu
      {...props}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}
    />
  );
}
