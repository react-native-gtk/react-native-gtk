import {createElement, useState} from 'react';
import {Text} from 'react-native';

import type {NativeProps} from '../components/menu-button/MenuButtonNativeComponent';
import {PopoverMenu} from './PopoverMenu';
import {tooltipAccessibility} from './tooltip';

// A GtkMenuButton: a button, named by its title, or its tooltip without one,
// which a press opens its menu with, after it, and closes it with again. It's
// expanded while the menu is open.
export default function GtkMenuButton({
  title,
  disabled = false,
  items = [],
  onSelect,
  ...props
}: NativeProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {createElement(
        'GtkMenuButton',
        {
          ...props,
          ...tooltipAccessibility(props, title),
          accessible: true,
          role: 'button',
          accessibilityState: {...props.accessibilityState, disabled, expanded: open},
          onPress: disabled ? undefined : () => setOpen(!open),
        },
        title ? <Text>{title}</Text> : null,
      )}
      {open && <PopoverMenu items={items} onSelect={onSelect} onClose={() => setOpen(false)} />}
    </>
  );
}
