import {createElement} from 'react';
import {Text} from 'react-native';

import type {NativeProps} from '../components/button/ButtonNativeComponent';

// A GtkButton: a button, named by its title, which a press presses unless
// it's disabled.
export default function GtkButton({title, disabled = false, onPress, ...props}: NativeProps) {
  return createElement(
    'GtkButton',
    {
      ...props,
      accessible: true,
      role: 'button',
      accessibilityState: {...props.accessibilityState, disabled},
      onPress: disabled ? undefined : onPress,
    },
    title ? <Text>{title}</Text> : null,
  );
}
