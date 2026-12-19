// Dialogs and modals: alerts, in libadwaita's alert dialog, in the window,
// and React Native's Modal, with a person's mouse and keyboard. Coordinates
// are documented in each screen.

import {click, keys} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// Opens the alert, in the window.
const OPEN_ALERT = click(104, 44);

export const DIALOGS_SCENARIOS = [
  // libadwaita's alert dialog, which shows in the window, centered, its
  // buttons stacked as they do not fit side by side: Delete, which is
  // destructive, 252 by 44 from (274, 265), Keep from (274, 321) and Cancel
  // from (274, 377).
  ...screen(
    'Alerts',
    {},
    {
      // And how assistive technologies see it. Escape then dismisses it, as
      // closing the window would first close the alert, not the window.
      '': [...OPEN_ALERT, 'screenshot', 'tree', ...keys('Escape')],
      // Delete, which the screen then shows was chosen.
      choice: [...OPEN_ALERT, ...click(400, 287)],
      // Escape is Cancel.
      escape: [...OPEN_ALERT, ...keys('Escape')],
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
      focus: [...click(104, 100), ...keys('Tab', 'Tab', 'Tab')],
    },
  ),
];
