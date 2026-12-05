import {createElement, useState} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {FlatMenuItem} from '../components/menu/Menu';

type Props = {
  items: readonly FlatMenuItem[];
  onSelect?: (event: NativeSyntheticEvent<{index: number}>) => void;
  onClose: () => void;
};

// The GtkPopoverMenu MenuButton and ContextMenu open: a menu of their items,
// each a menu item a press chooses, which closes the menu. A press on an item
// with a submenu shows the submenu in the menu's place, after an item that goes
// back, named after it, as GTK slides to it. An item with a check mark is a
// checkbox, as React Native Testing Library checks only those. An item's
// shortcut shows after its label, as GTK labels it, such as 'Ctrl+N'.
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
        shortcut={item.shortcut}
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
  shortcut?: string;
  onPress: () => void;
};

// GTK's label of a trigger, as gtk_accelerator_get_label gives it for the
// modifiers and keys apps use most.
function shortcutLabel(trigger: string): string {
  const names: Record<string, string> = {
    Control: 'Ctrl',
    Primary: 'Ctrl',
    Shift: 'Shift',
    Alt: 'Alt',
    Super: 'Super',
  };
  const modifiers = [...trigger.matchAll(/<(\w+)>/g)].map(([, name]) => names[name] ?? name);
  const key = trigger.replace(/<\w+>/g, '');
  return [...modifiers, key.length === 1 ? key.toUpperCase() : key].join('+');
}

function MenuItem({label, disabled = false, checked, shortcut, onPress}: MenuItemProps) {
  return createElement(
    'GtkMenuItem',
    {
      accessible: true,
      // Its label, without its shortcut, which GTK gives assistive
      // technologies apart.
      accessibilityLabel: label,
      role: checked == null ? 'menuitem' : 'checkbox',
      accessibilityState: {disabled, checked},
      onPress: disabled ? undefined : onPress,
    },
    <Text>{label}</Text>,
    shortcut ? <Text>{shortcutLabel(shortcut)}</Text> : null,
  );
}
