import {createElement, useState} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {FlatMenuItem} from '../menu/Menu';

type Props = {
  items: readonly FlatMenuItem[];
  onSelect?: (event: NativeSyntheticEvent<{index: number}>) => void;
  onClose: () => void;
};

// The GtkPopoverMenu MenuButton and ContextMenu open: a menu of their items,
// each a menu item a press chooses, which closes the menu. A press on an item
// with a submenu shows the submenu in the menu's place, after an item that goes
// back, named after it, as GTK slides to it. An item with a check mark is a
// checkbox, as React Native Testing Library checks only those.
export function PopoverMenu({items, onSelect, onClose}: Props) {
  // The item whose submenu shows, or -1 for the menu's own items.
  const [submenu, setSubmenu] = useState(-1);
  const shown = items.flatMap((item, index) => (item.parent === submenu ? [{item, index}] : []));
  return createElement(
    'GtkPopoverMenu',
    {accessible: true, role: 'menu'},
    submenu >= 0 && (
      <MenuItem
        key="back"
        label={items[submenu].label}
        onPress={() => setSubmenu(items[submenu].parent)}
      />
    ),
    shown.map(({item, index}) => (
      <MenuItem
        key={index}
        label={item.label}
        disabled={item.disabled}
        checked={item.checkable ? item.checked : undefined}
        onPress={() => {
          if (items.some(other => other.parent === index)) {
            setSubmenu(index);
          } else {
            onClose();
            onSelect?.({nativeEvent: {index}} as NativeSyntheticEvent<{index: number}>);
          }
        }}
      />
    )),
  );
}

type MenuItemProps = {
  label: string;
  disabled?: boolean;
  checked?: boolean;
  onPress: () => void;
};

function MenuItem({label, disabled = false, checked, onPress}: MenuItemProps) {
  return createElement(
    'GtkMenuItem',
    {
      accessible: true,
      role: checked == null ? 'menuitem' : 'checkbox',
      accessibilityState: {disabled, checked},
      onPress: disabled ? undefined : onPress,
    },
    <Text>{label}</Text>,
  );
}
