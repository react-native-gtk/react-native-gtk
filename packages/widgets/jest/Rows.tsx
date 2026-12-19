import {Children, createElement, isValidElement, type ReactNode, useState} from 'react';
import {type NativeSyntheticEvent, Text, TextInput} from 'react-native';

import type {NativeProps as ActionRowProps} from '../src/ActionRowNativeComponent';
import type {NativeProps as ComboRowProps} from '../src/ComboRowNativeComponent';
import type {NativeProps as SwitchRowProps} from '../src/SwitchRowNativeComponent';

// A row's children: the slots it shows before its title, and after it.
function slots(children: ReactNode, name: string) {
  return Children.toArray(children).filter(
    child => isValidElement<{name?: string}>(child) && child.props.name === name,
  );
}

function titles(title?: string | null, subtitle?: string | null) {
  return [
    title ? <Text key="title">{title}</Text> : null,
    subtitle ? <Text key="subtitle">{subtitle}</Text> : null,
  ];
}

// An AdwActionRow: an item of its list, named by its title and described by
// its subtitle, which a press activates if it's activatable.
export function AdwActionRow({
  title,
  subtitle,
  activatable = false,
  onActivate,
  children,
  ...props
}: ActionRowProps) {
  return createElement(
    'AdwActionRow',
    {
      ...props,
      accessible: true,
      role: 'listitem',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      accessibilityHint: props.accessibilityHint ?? (subtitle || undefined),
      onPress: activatable
        ? () => onActivate?.({nativeEvent: null} as NativeSyntheticEvent<null>)
        : undefined,
    },
    slots(children, 'prefix'),
    titles(title, subtitle),
    slots(children, 'suffix'),
  );
}

// An AdwSwitchRow: a switch, named by its title and described by its subtitle,
// checked as its value says, which a press toggles unless it's disabled.
export function AdwSwitchRow({
  title,
  subtitle,
  value = false,
  disabled = false,
  onValueChange,
  children,
  ...props
}: SwitchRowProps) {
  return createElement(
    'AdwSwitchRow',
    {
      ...props,
      accessible: true,
      role: 'switch',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      accessibilityHint: props.accessibilityHint ?? (subtitle || undefined),
      accessibilityState: {...props.accessibilityState, checked: value, disabled},
      onPress: disabled
        ? undefined
        : () =>
            onValueChange?.({nativeEvent: {value: !value}} as NativeSyntheticEvent<{
              value: boolean;
            }>),
    },
    slots(children, 'prefix'),
    titles(title, subtitle),
  );
}

// An AdwComboRow: a combo box, named by its title and described by its
// subtitle, whose value is the chosen item's label, or its first item's while
// no item has its value. With useSubtitle, the label is its subtitle, which
// describes it, in place of the app's. A press opens its list, unless it's
// disabled: an option for each item, selected while it's the chosen one, below
// a search box with enableSearch, which keeps those whose labels start with
// what's typed, whatever their case. Pressing one closes the list, and
// reports it unless it's the chosen one.
export function AdwComboRow({
  title,
  subtitle,
  items = [],
  value = '',
  useSubtitle = false,
  enableSearch = false,
  disabled = false,
  onValueChange,
  children,
  ...props
}: ComboRowProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const chosen = items.find(item => item.value === value) ?? items[0];
  return createElement(
    'AdwComboRow',
    {
      ...props,
      accessible: true,
      role: 'combobox',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      accessibilityHint:
        props.accessibilityHint ?? ((useSubtitle ? chosen?.label : subtitle) || undefined),
      accessibilityValue: chosen && !useSubtitle ? {text: chosen.label} : undefined,
      accessibilityState: {...props.accessibilityState, disabled, expanded: open},
      onPress: disabled
        ? undefined
        : () => {
            setOpen(!open);
            setSearch('');
          },
    },
    slots(children, 'prefix'),
    titles(title, useSubtitle ? chosen?.label : subtitle),
    !useSubtitle && chosen ? <Text key="value">{chosen.label}</Text> : null,
    slots(children, 'suffix'),
    open && enableSearch ? (
      <TextInput
        key="search"
        role="searchbox"
        accessibilityLabel="Search"
        value={search}
        onChangeText={setSearch}
      />
    ) : null,
    open
      ? items
          .filter(item => item.label.toLowerCase().startsWith(search.toLowerCase()))
          .map(item =>
            createElement('AdwComboRowItem', {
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
