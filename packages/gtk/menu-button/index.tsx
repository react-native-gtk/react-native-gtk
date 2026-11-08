import type {ViewProps} from 'react-native';

import {flattenMenu, type MenuSection} from '../menu/Menu';
import GtkMenuButton from './MenuButtonNativeComponent';

export type {MenuItem, MenuSection} from '../menu/Menu';

export type MenuButtonProps = Omit<ViewProps, 'children'> & {
  title?: string;
  // An icon of `@react-native-gtk/icons`, such as `icon={OpenMenuIcon}`.
  icon?: {iconName: string; addToTheme: () => void};
  // Or the name of one in the icon theme.
  iconName?: string;
  // The window's main menu, which F10 opens, as GNOME apps' have it in the
  // header bar.
  primary?: boolean;
  disabled?: boolean;
  // The menu's sections, in order.
  menu: MenuSection[];
};

// A GtkMenuButton, which opens a GTK popover menu of `menu`'s items, as the
// theme and GTK have them.
export function MenuButton({icon, iconName, menu, ...props}: MenuButtonProps) {
  icon?.addToTheme();
  const {items, handlers} = flattenMenu(menu);
  return (
    <GtkMenuButton
      {...props}
      iconName={icon?.iconName ?? iconName}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}
    />
  );
}
