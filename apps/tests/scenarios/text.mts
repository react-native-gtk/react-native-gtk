// Text: how it lays out, and selecting it, its links and its cursors, with a
// person's mouse and keyboard. TextSelection runs in both apps; its cases
// that run in both end in -gtk and -adwaita. Coordinates are documented in
// each screen.

import {chord, click, drag, keys, rightClick} from '@react-native-gtk/driver';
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
  ...screen(
    'TextSelection',
    {},
    {
      // Selecting doesn't change how the text looks until something is
      // selected, and assistive technologies read it, with its links.
      '': ['screenshot', 'tree'],
      'drag-gtk': [...SELECT_ACROSS, 'screenshot', 'tree'],
      // A double click selects a word, and a triple click all of it.
      word: [...click(90, 32), ...click(90, 32), 'screenshot', 'tree'],
      all: [...click(90, 32), ...click(90, 32), ...click(90, 32)],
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
          'wait 500',
          'screenshot',
          'tree',
          ...keys('Return'),
          'wait 500',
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
      // link in it, in the tree, as screenshots leave it out.
      cursors: [
        'move 90 138',
        'tree text-selection-cursor-link',
        'move 34 138',
        'tree text-selection-cursor-off-link',
        'move 90 32',
        'tree text-selection-cursor-selectable',
        'move 120 94',
        'tree text-selection-cursor-selectable-link',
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
    },
  ),
];
