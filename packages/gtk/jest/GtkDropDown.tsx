import {createElement, useState} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {NativeProps} from '../components/drop-down/DropDownNativeComponent';
import {tooltipAccessibility} from './tooltip';

// A GtkDropDown: a combo box that shows the chosen item's label, the item of
// its value, or its first while no item has its value. It's named by its
// label, or by the chosen item's without one, as GTK names it, and described
// by its tooltip. A press opens its list, unless it's disabled: an option for
// each item, selected while it's the chosen one. Pressing one closes the
// list, and reports it unless it's the chosen one.
export default function GtkDropDown({
  items = [],
  value = '',
  disabled = false,
  onValueChange,
  ...props
}: NativeProps) {
  const [open, setOpen] = useState(false);
  const chosen = items.find(item => item.value === value) ?? items[0];
  return createElement(
    'GtkDropDown',
    {
      ...props,
      ...tooltipAccessibility(props, chosen?.label),
      accessible: true,
      role: 'combobox',
      accessibilityValue: chosen ? {text: chosen.label} : undefined,
      accessibilityState: {...props.accessibilityState, disabled, expanded: open},
      onPress: disabled ? undefined : () => setOpen(!open),
    },
    chosen ? <Text key="value">{chosen.label}</Text> : null,
    open
      ? items.map(item =>
          createElement('GtkDropDownItem', {
            key: item.value,
            accessible: true,
            role: 'option',
            accessibilityLabel: item.label,
            accessibilityState: {selected: item === chosen},
            onPress: () => {
              setOpen(false);
              if (item !== chosen) {
                onValueChange?.({nativeEvent: {value: item.value}} as NativeSyntheticEvent<{
                  value: string;
                }>);
              }
            },
          }),
        )
      : null,
  );
}
