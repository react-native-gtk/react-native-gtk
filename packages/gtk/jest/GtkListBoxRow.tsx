import {createElement, use} from 'react';
import type {NativeSyntheticEvent} from 'react-native';

import type {NativeProps} from '../components/list-box/ListBoxRowNativeComponent';
import {SelectionModeContext} from './GtkListBox';

// A GtkListBoxRow: an item of the list, named by what it holds, and selected
// as its prop says. A press selects it, if its list lets a person select one
// and it isn't selected yet, then activates it, as a click does.
export default function GtkListBoxRow({
  selected = false,
  selectable = true,
  activatable = true,
  onSelect,
  onActivate,
  onExtentChange,
  onFocusEnter,
  ...props
}: NativeProps) {
  const selectionMode = use(SelectionModeContext);
  const selects = selectable && !selected && selectionMode !== 'none';
  const event = {nativeEvent: null} as NativeSyntheticEvent<null>;
  return createElement('GtkListBoxRow', {
    ...props,
    accessible: true,
    role: 'listitem',
    accessibilityState: {...props.accessibilityState, selected},
    onPress:
      selects || activatable
        ? () => {
            if (selects) {
              onSelect?.(event);
            }
            if (activatable) {
              onActivate?.(event);
            }
          }
        : undefined,
  });
}
