// Text: how it lays out, and selecting it, its links and its cursors, with a
// person's mouse and keyboard. TextSelection runs in both apps; its cases
// that run in both end in -gtk and -adwaita. Coordinates are documented in
// each screen.

import {chord, click, drag, keys, move, rightClick} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';
import {POPUP_ERRORS} from './errors.mts';

// Selects the first line of selectable text by dragging over it.
const SELECT_LINE = drag([60, 32], [200, 32]);
// Drags over selectable text, across a line's end.
const SELECT_ACROSS = drag([60, 32], [200, 50]);
// The text input, below the text.
const INPUT: [number, number] = [200, 272];
// Types into the text input, then selects all of it.
const TYPE_AND_SELECT = [
  ...click(...INPUT),
  ...keys('h', 'e', 'l', 'l', 'o'),
  ...chord('Control', 'a'),
];

export const TEXT_SCENARIOS = [
  ...screen('Text', {}, {'': []}),
  ...screen('TextWidth', {}, {'': []}),
  ...screen(
    'TextSelection',
    {},
    {
      // Selecting doesn't change how the text looks until something is
      // selected, and assistive technologies read it, with its links.
      '': ['screenshot', 'tree'],
      'drag-gtk': [...SELECT_ACROSS, 'screenshot', 'tree'],
      // A double click selects a word, and a triple click all of it.
      word: [...click(90, 32, 2), 'screenshot', 'tree'],
      all: click(90, 32, 3),
      // A click leaves a caret, which Shift and the arrows extend.
      keys: [
        ...click(60, 32),
        ...chord('Shift', 'Right', 'Right', 'Right', 'Right'),
        'screenshot',
        'tree',
      ],
      // What's selected is copied, and pastes into a text input.
      copy: [
        ...SELECT_LINE,
        ...chord('Control', 'c'),
        ...click(...INPUT),
        ...chord('Control', 'v'),
      ],
      // The secondary button opens a menu, in a popover of its own, whose
      // first item, which has the keyboard, copies.
      menu: {
        expectedErrors: POPUP_ERRORS,
        steps: [
          ...SELECT_LINE,
          ...rightClick(120, 32),
          'screenshot',
          'tree',
          ...keys('Return'),
          ...click(...INPUT),
          ...chord('Control', 'v'),
          'screenshot text-selection-menu-copy',
        ],
      },
      // A link in selectable text still takes a click, but not a drag over
      // it.
      'link-click': click(120, 92),
      'link-drag': drag([120, 92], [200, 92]),
      // The cursor over a link, then off it, over selectable text, and over a
      // link in it.
      cursors: [
        move(90, 138),
        'cursor pointer',
        move(34, 138),
        'cursor default',
        move(90, 32),
        'cursor text',
        move(120, 94),
        'cursor pointer',
      ],
      // Text selected in a text input shows as in selectable text.
      'input-selected-gtk': TYPE_AND_SELECT,
      // Tab selects all of selectable text, then reaches its link, which
      // Return activates; then the text that can't be selected, and each of
      // its links.
      tab: [
        ...keys('Tab'),
        'screenshot',
        ...keys('Tab', 'Tab', 'Return'),
        'screenshot text-selection-tab-link',
        'tree text-selection-tab-link',
      ],
      'links-tab': [...keys('Tab', 'Tab', 'Tab', 'Tab', 'Return'), 'screenshot', 'tree'],
      // Shift+Tab reaches the last link first.
      'links-tab-backward': [...click(...INPUT), ...chord('Shift', 'Tab'), ...keys('Return')],
      // A focused link's ring in GTK's own dark high-contrast theme, which
      // draws it in white.
      'links-tab-dark-high-contrast': {
        colorScheme: 'dark',
        highContrast: true,
        steps: [...keys('Tab', 'Tab', 'Tab', 'Tab'), 'screenshot'],
      },
    },
  ),
  // In libadwaita's stylesheet: selected text in its accent color, and gray
  // once the focus leaves; selected text in a text input.
  ...screen(
    'TextSelection',
    {app: 'adwaita'},
    {
      'drag-adwaita': [
        ...SELECT_ACROSS,
        'screenshot',
        ...click(...INPUT),
        'screenshot text-selection-unfocused-adwaita',
      ],
      'input-selected-adwaita': TYPE_AND_SELECT,
      // A focused link's ring in libadwaita's accent color, fainter than with
      // high contrast.
      'links-tab-adwaita': [...keys('Tab', 'Tab', 'Tab', 'Tab'), 'screenshot'],
      'links-tab-high-contrast-adwaita': {
        highContrast: true,
        steps: [...keys('Tab', 'Tab', 'Tab', 'Tab'), 'screenshot'],
      },
    },
  ),
];
