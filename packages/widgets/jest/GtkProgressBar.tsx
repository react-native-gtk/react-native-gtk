import {createElement} from 'react';
import {Text} from 'react-native';

import type {NativeProps} from '../src/ProgressBarNativeComponent';

// A GtkProgressBar: a progress bar, whose value is its fraction, from 0 to 1,
// as GTK gives it, with its text.
export default function GtkProgressBar({progress, text, ...props}: NativeProps) {
  const now =
    progress != null && Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  return createElement(
    'GtkProgressBar',
    {...props, accessible: true, role: 'progressbar', accessibilityValue: {min: 0, max: 1, now}},
    text ? <Text>{text}</Text> : null,
  );
}
