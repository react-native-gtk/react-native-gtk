// Dialogs and modals: alerts, in GTK's alert dialog, a window of its own, or
// in libadwaita's, in the window, and React Native's Modal, with a person's
// mouse and keyboard. Alerts runs in both apps; the
// Adwaita app's cases end in -adwaita. Coordinates are documented in each
// screen.

import {FOCUS_MOVED, click, keys, wait} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// Opens the alert, a window of its own that the driver centers on the
// screen, full screen: 240 by 131, from (280, 234).
const OPEN_ALERT = [...click(104, 44), FOCUS_MOVED];
// Opens libadwaita's alert, in the window, once it has slid in and takes
// clicks.
const OPEN_ADWAITA_ALERT = [...click(104, 44), wait(500)];

export const DIALOGS_SCENARIOS = [
  ...screen(
    'Alerts',
    {},
    {
      gtk: OPEN_ALERT,
      // Delete, in the dialog, which the screen then shows was chosen.
      choice: [...OPEN_ALERT, ...click(480, 344), FOCUS_MOVED],
      // Escape is Cancel, which the screen then shows was chosen.
      escape: [...OPEN_ALERT, ...keys('Escape'), FOCUS_MOVED],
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
      // And how assistive technologies see it. Escape then dismisses it, as
      // closing the window would first close the alert, not the window.
      adwaita: [...OPEN_ADWAITA_ALERT, 'screenshot', 'tree', ...keys('Escape')],
      // Delete, which the screen then shows was chosen.
      'choice-adwaita': [...OPEN_ADWAITA_ALERT, ...click(400, 287)],
      // Escape is Cancel.
      'escape-adwaita': [...OPEN_ADWAITA_ALERT, ...keys('Escape')],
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
      // The focus stays in it, once it shows and has taken it.
      focus: [...click(104, 100), wait(300), ...keys('Tab', 'Tab', 'Tab')],
    },
  ),
];
