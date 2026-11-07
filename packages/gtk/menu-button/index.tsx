import type {ViewProps} from 'react-native';

import GtkMenuButton, {type NativeMenuItem} from './MenuButtonNativeComponent';

export type MenuItem = {
  label: string;
  // A person chose it. Not called for an item with a submenu, which opens
  // it.
  onSelect?: () => void;
  disabled?: boolean;
  // A check mark, checked or not. Without it, the item has none.
  checked?: boolean;
  // The sections of the menu it opens.
  submenu?: MenuSection[];
};

// Items the menu shows together, separated from the other sections.
export type MenuSection = MenuItem[];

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

// Adds the items of `sections` to `items`, with `parent` the index of the
// item whose submenu they are, or -1, and each one's onSelect to
// `handlers`, at the same index.
function flatten(
  sections: MenuSection[],
  parent: number,
  items: NativeMenuItem[],
  handlers: (MenuItem['onSelect'] | undefined)[],
) {
  sections.forEach((section, sectionIndex) => {
    for (const item of section) {
      const index = items.length;
      items.push({
        label: item.label,
        section: sectionIndex,
        parent,
        disabled: item.disabled ?? false,
        checkable: item.checked != null,
        checked: item.checked ?? false,
      });
      handlers.push(item.submenu == null ? item.onSelect : undefined);
      if (item.submenu != null) {
        flatten(item.submenu, index, items, handlers);
      }
    }
  });
}

// A GtkMenuButton, which opens a GTK popover menu of `menu`'s items, as the
// theme and GTK have them.
export function MenuButton({icon, iconName, menu, ...props}: MenuButtonProps) {
  icon?.addToTheme();
  const items: NativeMenuItem[] = [];
  const handlers: (MenuItem['onSelect'] | undefined)[] = [];
  flatten(menu, -1, items, handlers);
  return (
    <GtkMenuButton
      {...props}
      iconName={icon?.iconName ?? iconName}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}
    />
  );
}
