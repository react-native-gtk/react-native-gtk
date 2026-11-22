import {Children, createElement, isValidElement, type ReactNode} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {NativeProps as ActionRowProps} from '../src/ActionRowNativeComponent';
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
