import {Children, createElement, type Ref, useImperativeHandle, useState} from 'react';
import {StyleSheet, Text} from 'react-native';

import type {NativeProps} from '../components/menu-button/MenuButtonNativeComponent';
import {isPopoverContent, PopoverDialog} from './GtkPopover';
import {PopoverMenu} from './PopoverMenu';
import {tooltipAccessibility} from './tooltip';

// What closePopover gets.
type Handle = {closePopover: () => void};

// A GtkMenuButton: a button, named by its title, or its tooltip without one,
// which a press opens its menu with, after it, and closes it with again. It's
// expanded while the menu is open. With a popover slot, it opens a dialog of
// that instead, named as the button is, which Escape closes, and which stays
// mounted while closed, out of sight.
export default function GtkMenuButton({
  ref,
  title,
  disabled = false,
  items = [],
  onSelect,
  children,
  ...props
}: NativeProps & {ref?: Ref<Handle>}) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({closePopover: () => setOpen(false)}), []);
  const slot = Children.toArray(children).find(isPopoverContent);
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
      {slot != null
        ? createElement(
            'GtkPopoverHolder',
            {style: open ? undefined : styles.closed},
            <PopoverDialog
              label={props.accessibilityLabel ?? (title || undefined)}
              onRequestClose={() => setOpen(false)}>
              {slot}
            </PopoverDialog>,
          )
        : open && <PopoverMenu items={items} onSelect={onSelect} onClose={() => setOpen(false)} />}
    </>
  );
}

// Its commands, which setup.js gives as the spec's: it closes its popover.
export const menuButtonCommands = {
  closePopover(view: Handle) {
    view.closePopover();
  },
};

const styles = StyleSheet.create({
  closed: {display: 'none'},
});
