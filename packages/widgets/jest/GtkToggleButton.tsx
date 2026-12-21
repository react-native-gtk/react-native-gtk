import {createElement} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {ActiveChangeEvent, NativeProps} from '../src/ToggleButtonNativeComponent';
import {tooltipAccessibility} from './tooltip';

// A GtkToggleButton: a toggle button, named by its title, or its tooltip
// without one, checked while it's active, as React Native describes a toggle
// button that's on, which a press toggles unless it's disabled.
export default function GtkToggleButton({
  title,
  active = false,
  disabled = false,
  onActiveChange,
  ...props
}: NativeProps) {
  return createElement(
    'GtkToggleButton',
    {
      ...props,
      ...tooltipAccessibility(props, title),
      accessible: true,
      role: 'togglebutton',
      accessibilityState: {...props.accessibilityState, checked: active, disabled},
      onPress: disabled
        ? undefined
        : () =>
            onActiveChange?.({
              nativeEvent: {active: !active},
            } as NativeSyntheticEvent<ActiveChangeEvent>),
    },
    title ? <Text>{title}</Text> : null,
  );
}
