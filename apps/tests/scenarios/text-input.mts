// Text inputs and GTK's entries: typing, editing, selecting and submitting
// with a person's keyboard and mouse, and what JavaScript controls.
// Coordinates are documented in each screen.

import {chord, click, drag, keys, text} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';
import {TEXT_VIEW_ERRORS} from './errors.mts';
import {FADED} from './scroll.mts';

// The TextInput screen's single-line input, which has the focus, and its
// Clear button.
const CLEAR: [number, number] = [372, 44];

// Clicks an entry of the Entries screen, then types into it.
const typeInto = (x: number, y: number, value: string) => [...click(x, y), ...text(value)];

// Steps in the TextInputStyledText screen's input with the focus, from the
// start of its text, which the `start` key moves the cursor to: typing in
// "Bold", at its end, and at the start; deleting from inside "then" into
// "italic"; selecting "then" and pressing Bold; and copying "Bold" and
// pasting it at the end.
const styledTyping = (start: string) => [
  ...keys(start, 'Right', 'Right'),
  ...text('xx'),
  ...keys('Right', 'Right'),
  ...text('yy'),
  ...keys(start),
  ...text('zz'),
];
const styledDelete = (start: string) => [
  ...keys(start, ...Array(6).fill('Right')),
  ...chord('Shift', ...Array(7).fill('Right')),
  ...keys('BackSpace'),
];
const styledBold = (start: string) => [
  ...keys(start, ...Array(5).fill('Right')),
  ...chord('Shift', ...Array(4).fill('Right')),
  ...click(64, 44),
];
// Typing "!" at the end, bolding "then", then undoing, which leaves both, as
// a restyle clears the undo history.
const styledUndo = (start: string, end: string) => [
  ...keys(end),
  ...text('!'),
  ...styledBold(start),
  ...keys('Control+z'),
];
const styledPaste = (start: string, end: string) => [
  ...keys(start),
  ...chord('Shift', ...Array(4).fill('Right')),
  ...keys('Control+c', end, 'Control+v'),
];
// Where a click puts the focus in its multiline input.
const STYLED_MULTILINE: [number, number] = [200, 152];

export const TEXT_INPUT_SCENARIOS = [
  ...screen(
    'TextInput',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {
      '': ['screenshot', 'tree'],
      // Typing, then the Clear button, with which JavaScript clears it, so
      // the placeholder shows again.
      typing: [
        ...text('Hello GTK'),
        'screenshot',
        ...click(...CLEAR),
        'screenshot text-input-clear',
      ],
      // Typing, a correction, and Return, which submits.
      submit: [...text('Hello GTX'), ...keys('BackSpace'), ...text('K\n')],
      'large-text': {textScale: 1.25, steps: []},
      // The multiline input's placeholder, which the host draws, dimmed less,
      // as the theme dims an entry's with high contrast.
      'high-contrast': {highContrast: true, steps: ['screenshot']},
      // Dragging over text selects it, and typing replaces it.
      selection: [...text('hello'), ...drag([40, 44], [300, 44]), ...text('ok')],
      // Text selected in a multiline input shows as in selectable text.
      'multiline-selected': [...click(200, 150), ...text('hello'), ...chord('Control', 'a')],
    },
  ),
  // Nested Texts in a single-line input and a multiline one, each in its own
  // style; the multiline one grows to fit its larger text. Typed text takes
  // the style of the text before it, or at the start, after it, and pasted
  // text too, being plain; JavaScript restyles text it has, and the
  // selection counts the text's characters, whatever their styles.
  ...screen(
    'TextInputStyledText',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {
      '': ['screenshot'],
      accessibility: ['tree'],
      typing: styledTyping('Home'),
      'multiline-typing': [...click(...STYLED_MULTILINE), ...styledTyping('Control+Home')],
      delete: styledDelete('Home'),
      'multiline-delete': [...click(...STYLED_MULTILINE), ...styledDelete('Control+Home')],
      bold: styledBold('Home'),
      'multiline-bold': [...click(...STYLED_MULTILINE), ...styledBold('Control+Home')],
      undo: styledUndo('Home', 'End'),
      'multiline-undo': [
        ...click(...STYLED_MULTILINE),
        ...styledUndo('Control+Home', 'Control+End'),
      ],
      paste: styledPaste('Home', 'End'),
      'multiline-paste': [
        ...click(...STYLED_MULTILINE),
        ...styledPaste('Control+Home', 'Control+End'),
      ],
      // The selection over each style, its own colors included.
      selected: chord('Control', 'a'),
      'multiline-selected': [...click(...STYLED_MULTILINE), ...chord('Control', 'a')],
    },
  ),
  // The same inputs without undo histories of their own: Ctrl+Z and
  // Ctrl+Shift+Z reach the app's shortcuts, whose history brings back each
  // step's styles and selection. Undoing the bold of "then" leaves the "!"
  // typed before it, with "then" selected again; undoing a deletion brings
  // back "italic" in italics; redoing bolds "then" again.
  ...screen(
    'TextInputOwnUndo',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {
      undo: styledUndo('Home', 'End'),
      'multiline-undo': [
        ...click(...STYLED_MULTILINE),
        ...styledUndo('Control+Home', 'Control+End'),
      ],
      'undo-delete': [...styledDelete('Home'), ...keys('Control+z')],
      'multiline-undo-delete': [
        ...click(...STYLED_MULTILINE),
        ...styledDelete('Control+Home'),
        ...keys('Control+z'),
      ],
      redo: [...styledUndo('Home', 'End'), ...keys('Control+Shift+z')],
    },
  ),
  // The content sizes of an input that grows with its text: its placeholder's
  // line as it mounts, then each new line's, typed a line at a time, until its
  // maximum height, whose scrolling text grows its content no more, as a
  // layout must change for React Native to hear of one. Past it, the text
  // scrolls within the input, keeping the cursor's line in view. A
  // single-line input's as it mounts.
  ...screen(
    'TextInputContentSize',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {
      '': [
        ...click(174, 44),
        ...['a\n', 'b\n', 'c\n', 'd\n', 'e\n', 'f\n', 'g\n', 'h'].flatMap(text),
        FADED,
      ],
    },
  ),
  // Real GtkEntries, as libadwaita styles them; a person's typing and
  // submitting, which GTK handles, with JavaScript controlling the text; and
  // JavaScript clearing it, which shows the placeholder again.
  ...screen(
    'Entries',
    {},
    {
      '': ['screenshot', 'tree'],
      input: typeInto(100, 40, 'hi\n'),
      clear: [...typeInto(100, 40, 'hi'), ...click(60, 180)],
      // Typing in a search entry, then its clear icon, which JavaScript hears
      // of.
      search: [
        ...typeInto(100, 225, 'hi'),
        'screenshot',
        ...click(306, 225),
        'screenshot entries-search-clear',
      ],
      // A controlled password stays hidden as it rerenders, and shows when
      // asked to, and stays so as it rerenders with another key.
      password: [
        ...typeInto(100, 271, 'hi'),
        'screenshot',
        ...click(306, 271),
        ...typeInto(100, 271, 'o'),
        'screenshot entries-password-peek',
      ],
    },
  ),
];
