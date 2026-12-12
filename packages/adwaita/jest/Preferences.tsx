import {ListBox} from '@react-native-gtk/gtk/components';
import {Slot} from '@react-native-gtk/gtk/slot';
import {Children, createElement, isValidElement, type ReactNode} from 'react';
import {Text} from 'react-native';

import type {NativeProps as PreferencesGroupProps} from '../src/PreferencesGroupNativeComponent';
import type {NativeProps as PreferencesPageProps} from '../src/PreferencesPageNativeComponent';

// The name of the slot a child fills, or none for a row.
function slotName(child: ReactNode) {
  return isValidElement<{name: string}>(child) && child.type === Slot
    ? child.props.name
    : undefined;
}

// An AdwPreferencesGroup: a group, named by its title and described by its
// description, with its header's suffix, then its rows, in a list no one
// selects in, then its footer.
export function AdwPreferencesGroup({
  title,
  description,
  separateRows,
  children,
  ...props
}: PreferencesGroupProps & {children?: ReactNode}) {
  const all = Children.toArray(children);
  const rows = all.filter(child => slotName(child) == null);
  return createElement(
    'AdwPreferencesGroup',
    {
      ...props,
      accessible: true,
      role: 'group',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      accessibilityHint: props.accessibilityHint ?? (description || undefined),
    },
    title ? <Text key="title">{title}</Text> : null,
    description ? <Text key="description">{description}</Text> : null,
    all.filter(child => slotName(child) === 'header-suffix'),
    rows.length > 0 ? (
      <ListBox key="rows" selectionMode="none">
        {rows}
      </ListBox>
    ) : null,
    all.filter(child => slotName(child) === 'footer'),
  );
}

// An AdwPreferencesPage: its description, then its groups.
export function AdwPreferencesPage({
  description,
  descriptionCentered,
  children,
  ...props
}: PreferencesPageProps & {children?: ReactNode}) {
  return createElement(
    'AdwPreferencesPage',
    props,
    description ? <Text>{description}</Text> : null,
    children,
  );
}
