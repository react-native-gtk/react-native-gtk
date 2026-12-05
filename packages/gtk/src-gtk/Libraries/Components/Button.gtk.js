/**
 * @flow strict-local
 * @format
 */

import type {GestureResponderEvent} from '../Types/CoreEventTypes';
import type {ColorValue} from '../StyleSheet/StyleSheet';
import type {AccessibilityState} from './View/ViewAccessibility';

import GtkButton from '../../components/button/ButtonNativeComponent';
import * as React from 'react';

// Button's props, on a real GtkButton rather than a touchable with a Text. On
// Android's and iOS's, Button is the platform's own look; here, GTK has the
// widget for it. What is only for Android and TV has no meaning here.
export type ButtonProps = $ReadOnly<{
  title: string,
  onPress?: (event?: GestureResponderEvent) => unknown,
  color?: ?ColorValue,
  disabled?: ?boolean,
  accessible?: ?boolean,
  accessibilityLabel?: ?string,
  'aria-label'?: ?string,
  accessibilityHint?: ?string,
  accessibilityState?: ?AccessibilityState,
  'aria-disabled'?: ?boolean,
  testID?: ?string,
  ...
}>;

const Button: component(
  ref?: React.RefSetter<React.ElementRef<typeof GtkButton>>,
  ...props: ButtonProps
) = ({
  ref,
  title,
  onPress,
  color,
  disabled,
  accessible,
  accessibilityLabel,
  'aria-label': ariaLabel,
  accessibilityHint,
  accessibilityState,
  'aria-disabled': ariaDisabled,
  testID,
}: {
  ref?: React.RefSetter<React.ElementRef<typeof GtkButton>>,
  ...ButtonProps,
}): React.Node => {
  if (typeof title !== 'string') {
    throw new Error('The title prop of a Button must be a string');
  }
  return (
    <GtkButton
      ref={ref}
      title={title}
      color={color}
      disabled={
        disabled ?? ariaDisabled ?? accessibilityState?.disabled ?? false
      }
      onPress={onPress}
      accessible={accessible}
      accessibilityLabel={ariaLabel ?? accessibilityLabel}
      accessibilityHint={accessibilityHint}
      testID={testID}
    />
  );
};

Button.displayName = 'Button';

export default Button;
