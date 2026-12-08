/**
 * @flow strict-local
 * @format
 */

import type {GestureResponderEvent} from '../Types/CoreEventTypes';
import type {ColorValue} from '../StyleSheet/StyleSheet';

import * as React from 'react';

// React Native is deprecating Button, for a button of each app's own. On GTK,
// that button is `Button` from `@react-native-gtk/gtk/components`, GTK's own,
// so React Native's isn't there: rendering it throws, naming the one to use.
export type ButtonProps = $ReadOnly<{
  title: string,
  onPress?: (event?: GestureResponderEvent) => unknown,
  color?: ?ColorValue,
  disabled?: ?boolean,
  ...
}>;

export type ButtonInstance = empty;

const Button: component(...ButtonProps) = (): React.Node => {
  throw new Error(
    "React Native's Button isn't available on GTK. Use Button from " +
      "'@react-native-gtk/gtk/components', GTK's own, with the same title, " +
      'onPress, color and disabled props.',
  );
};

Button.displayName = 'Button';

export default Button;
