// The keyboard focus: Tab and Shift+Tab through views by their position,
// Return and Space on the focused view, the focus of assistive technologies,
// and what keeps the focus while a dialog's window has it. Coordinates are
// documented in each screen.

import {FOCUS_MOVED, chord, click, keys, text} from '@react-native-gtk/driver';
import {screen} from '../harness/scenario.mts';

export const FOCUS_SCENARIOS = [
  ...screen(
    'Focus',
    {},
    {
      // Tab through the focusable views, by their position on the screen
      // rather than their written order: the child, below the row's middle,
      // after it; then on to the button, which Return presses.
      '': [
        ...keys('Tab', 'Tab', 'Tab', 'Tab'),
        'screenshot',
        ...keys('Tab', 'Return'),
        'screenshot focus-return',
      ],
      // Shift+Tab from nothing focused: the button, then the child, then the
      // last of the row.
      previous: chord('Shift', 'Tab', 'Tab', 'Tab'),
      // The button, focused, pressed as Return and Space press it: it becomes
      // a link, and keeps the focus, with no blur.
      activate: [...chord('Shift', 'Tab'), ...keys('Return', 'Space')],
      // The focus of assistive technologies, given to the view that is not
      // focusable, which keeps it until Tab moves on, and is no Tab stop
      // after.
      accessibility: [...click(348, 144), ...keys('Tab'), ...chord('Shift', 'Tab')],
    },
  ),
  // An alert takes the keyboard from the window, and gives it back: the input
  // keeps its text, as it neither loses the focus nor takes it again; and the
  // same for a focusable view, which Return pressed.
  ...screen(
    'WindowFocus',
    {},
    {
      'text-input': [
        ...click(144, 44),
        ...text('hi'),
        ...click(104, 100),
        FOCUS_MOVED,
        ...keys('Return'),
        FOCUS_MOVED,
      ],
      view: [...keys('Tab', 'Tab', 'Return'), FOCUS_MOVED, ...keys('Return'), FOCUS_MOVED],
    },
  ),
];
