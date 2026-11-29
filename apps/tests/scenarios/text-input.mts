// Text inputs and GTK's entries: typing, editing, selecting and submitting
// with a person's keyboard and mouse, and what JavaScript controls. TextInput
// and Entries run in both apps; their cases that run in both end in -gtk and
// -adwaita. Coordinates are documented in each screen.

import {chord, click, drag, keys, text} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';
import {TEXT_VIEW_ERRORS} from './errors.mts';

// The TextInput screen's single-line input, which has the focus, and its
// Clear button.
const CLEAR: [number, number] = [372, 44];

// Clicks an entry of the Entries screen, then types into it.
const typeInto = (x: number, y: number, value: string) => [...click(x, y), ...text(value)];

export const TEXT_INPUT_SCENARIOS = [
  ...screen(
    'TextInput',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {
      '': ['screenshot', 'tree'],
      // Typing, then the Clear button, with which JavaScript clears it, so
      // the placeholder shows again.
      'typing-gtk': [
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
  ...screen(
    'TextInput',
    {app: 'adwaita', expectedErrors: TEXT_VIEW_ERRORS},
    {'typing-adwaita': text('Hello GTK')},
  ),
  // The content sizes of an input that grows with its text: its placeholder's
  // line as it mounts, then each new line's, typed a line at a time, until its
  // maximum height, whose
  // scrolling text grows its content no more, as a layout must change for
  // React Native to hear of one. A single-line input's as it mounts.
  ...screen(
    'TextInputContentSize',
    {expectedErrors: TEXT_VIEW_ERRORS},
    {'': [...click(174, 44), ...['a\n', 'b\n', 'c\n', 'd\n', 'e\n', 'f'].flatMap(text)]},
  ),
  // Real GtkEntries, as GTK's own theme styles them.
  ...screen('Entries', {}, {gtk: []}),
  // As libadwaita styles them; a person's typing and submitting, which GTK
  // handles, with JavaScript controlling the text; and JavaScript clearing
  // it, which shows the placeholder again.
  ...screen(
    'Entries',
    {app: 'adwaita'},
    {
      adwaita: ['screenshot', 'tree'],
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
