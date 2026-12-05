import {createElement} from 'react';
import {Text} from 'react-native';

import type {NativeProps} from '../components/button/ButtonNativeComponent';
import {tooltipAccessibility} from './tooltip';

// A GtkButton: a button, named by its title, or its tooltip without one,
// which a press presses unless it's disabled.
export default function GtkButton({title, disabled = false, onPress, ...props}: NativeProps) {
  return createElement(
    'GtkButton',
    {
      ...props,
      ...tooltipAccessibility(props, title),
      accessible: true,
      role: 'button',
      accessibilityState: {...props.accessibilityState, disabled},
      onPress: disabled ? undefined : onPress,
    },
    title ? <Text>{title}</Text> : null,
  );
}
