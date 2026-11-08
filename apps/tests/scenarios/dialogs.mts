// Dialogs and modals: alerts and prompts, in GTK's dialogs, windows of their
// own, or in libadwaita's alert dialog, in the window, and React Native's
// Modal, with a person's mouse and keyboard. Alerts runs in both apps; the
// Adwaita app's cases end in -adwaita. Coordinates are documented in each
// screen.

import {FOCUS_MOVED, click, keys, text} from '@react-native-gtk/driver';
import {screen} from '../harness/scenario.mts';

// Opens the alert, a window of its own that Weston's kiosk shell centers on
// the screen: 240 by 131, from (280, 234).
const OPEN_ALERT = [...click(104, 44), FOCUS_MOVED];
// Opens the prompt, in a window of its own, with its default text selected.
const OPEN_PROMPT = [...click(104, 100), FOCUS_MOVED];
// Open libadwaita's alert and prompt, in the window, once they have slid in
// and take clicks.
const OPEN_ADWAITA_ALERT = [...click(104, 44), 'wait 500'];
const OPEN_ADWAITA_PROMPT = [...click(104, 100), 'wait 500'];

export const DIALOGS_SCENARIOS = [
  ...screen(
    'Alerts',
    {},
    {
      gtk: OPEN_ALERT,
      // Delete, in the dialog, which the screen then shows was chosen.
      choice: [...OPEN_ALERT, ...click(480, 344), FOCUS_MOVED],
      // Typing replaces the default, and Return is OK.
      prompt: [
        ...OPEN_PROMPT,
        'screenshot',
        ...text('ok\n'),
        FOCUS_MOVED,
        'screenshot alerts-prompt-return',
      ],
      // Escape is Cancel, which leaves what was chosen.
      'prompt-escape': [...OPEN_PROMPT, ...text('ok'), ...keys('Escape'), FOCUS_MOVED],
    },
  ),
  // libadwaita's alert dialog, which shows in the window, centered, its
  // buttons stacked as they do not fit side by side: Delete, which is
  // destructive, 252 by 44 from (274, 265), Keep from (274, 321) and Cancel
  // from (274, 377).
  ...screen(
    'Alerts',
    {app: 'adwaita'},
    {
      // And how assistive technologies see it.
      adwaita: [...OPEN_ADWAITA_ALERT, 'screenshot', 'tree'],
      // Delete, which the screen then shows was chosen.
      'choice-adwaita': [...OPEN_ADWAITA_ALERT, ...click(400, 287)],
      // The prompt's text field has the focus: typing replaces the default,
      // and Return is OK.
      'prompt-adwaita': [
        ...OPEN_ADWAITA_PROMPT,
        'screenshot',
        ...text('ok\n'),
        'screenshot alerts-prompt-return-adwaita',
      ],
      // Escape is Cancel, which leaves what was chosen.
      'prompt-escape-adwaita': [...OPEN_ADWAITA_PROMPT, ...text('ok'), ...keys('Escape')],
    },
  ),
  ...screen(
    'Modal',
    {},
    {
      // A full-screen modal that slides up, and its events once it closes.
      '': [...click(104, 44), 'screenshot', ...click(104, 44), 'screenshot modal-dismissed'],
      // A transparent modal over the screen, which takes the presses on what
      // it covers, and closes with Escape.
      transparent: [
        ...click(104, 100),
        'screenshot',
        'tree',
        ...click(104, 156),
        ...keys('Escape'),
        'screenshot modal-escape',
      ],
      // The focus stays in it.
      focus: [...click(104, 100), ...keys('Tab', 'Tab', 'Tab')],
    },
  ),
];
