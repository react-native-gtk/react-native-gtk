// The keyboard focus: Tab and Shift+Tab through views by their position,
// Return and Space on the focused view, the focus of assistive technologies,
// and what keeps the focus while an alert has it. Coordinates are
// documented in each screen.

import {chord, click, keyDown, keyUp, keys, text, wait} from '../harness/input.mts';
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
      activate: [...chord('Shift', 'Tab'), ...keys('Return', 'space')],
      // The focus of assistive technologies, given to the view that is not
      // focusable, which keeps it until Tab moves on, and is no Tab stop
      // after.
      accessibility: [...click(348, 144), ...keys('Tab'), ...chord('Shift', 'Tab')],
    },
  ),
  // An alert takes the keyboard from the views, and gives it back: the input
  // keeps its text, as it neither loses the focus nor takes it again, while
  // the alert shows and once it closes; and the same for a focusable view,
  // which Return pressed.
  ...screen(
    'WindowFocus',
    {},
    {
      'text-input': [
        ...click(144, 44),
        ...text('hi'),
        ...click(104, 100),
        wait(500),
        'screenshot window-focus-text-input-alert',
        ...keys('Return'),
        wait(500),
        'screenshot',
      ],
      view: [...keys('Tab', 'Tab', 'Return'), wait(500), ...keys('Return'), wait(500)],
    },
  ),
  // Key events go to the focused view, and bubble; ref.focus() and
  // ref.blur() move the focus.
  ...screen(
    'KeyEvents',
    {},
    {
      // Outer, focused from JavaScript: a key, one with Shift, and Tab, whose
      // release goes to Inner, which it moved the focus to.
      '': [...click(104, 164), ...keys('a'), ...chord('Shift', 'b'), ...keys('Tab', 'Left')],
      // Control with a key: Control's own events count it as held while down.
      modifiers: [...click(104, 164), ...chord('Control', 'z')],
      // Inner focused, then Outer, then Outer blurred: the last key goes
      // nowhere.
      blur: [
        ...click(288, 164),
        ...keys('Escape'),
        ...click(104, 164),
        ...keys('Escape'),
        ...click(472, 164),
        ...keys('a'),
      ],
      // A key held repeats, listed once.
      repeat: [...click(104, 164), keyDown('x'), wait(1000), keyUp('x')],
      // A text input's keys, which reach it too.
      'text-input': [...click(308, 44), ...text('hi'), ...keys('BackSpace')],
    },
  ),
  // Keyboard shortcuts: the window's, a view's only while the focus is in it,
  // and menu items', which their menus show.
  ...screen(
    'Shortcuts',
    {},
    {
      // Ctrl+N with nothing focused, then in the editor, where Ctrl+Return
      // goes only now; Ctrl+E chooses Archive.
      '': [
        ...chord('Control', 'n'),
        ...chord('Control', 'Return'),
        ...click(144, 44),
        ...chord('Control', 'n'),
        ...chord('Control', 'Return'),
        ...chord('Control', 'e'),
      ],
      // Delete chooses the context menu's item only while the focus is in
      // its view.
      'context-menu': [...keys('Delete'), ...keys('Tab', 'Tab', 'Tab', 'Delete')],
      // The menu shows Archive's shortcut.
      menu: click(64, 108),
      // Under a Modal, the screen's and the menu's shortcuts do nothing, and
      // the modal's own works; then Escape closes it.
      modal: [
        ...click(80, 236),
        ...chord('Control', 'n'),
        ...chord('Control', 'e'),
        ...chord('Control', 's'),
        ...keys('Escape'),
        ...chord('Control', 'n'),
      ],
    },
  ),
];
