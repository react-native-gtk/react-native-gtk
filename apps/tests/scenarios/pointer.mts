// A person's mouse and finger on views and GTK's widgets: presses, clicks,
// drags and hover. Controls and Buttons run in both apps; their cases that
// run in both end in -gtk and -adwaita. Coordinates are documented in each
// screen.

import {click, drag, keys, move, rightClick, wait} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

export const POINTER_SCENARIOS = [
  ...screen(
    'Touch',
    {},
    {
      // Clicks on the first button twice, and through the overlay to the
      // second, then on the first nested Text.
      '': [
        ...click(124, 48),
        ...click(124, 48),
        ...click(124, 120),
        'screenshot',
        ...click(50, 182),
        'screenshot touch-click',
      ],
      // A nested Text gets its own presses, and the paragraph its text's.
      text: [...click(40, 182), ...click(40, 210), ...click(40, 238)],
      // Pressing, dragging off and releasing there is no press.
      'press-drag-off': drag([124, 48], [600, 400]),
      // A press 10 outside the small Pressable's frame, inside its hitSlop,
      // presses it; one 30 outside doesn't.
      'hit-slop': [...click(290, 44), ...click(270, 44)],
      // Clicks through the overlays on GTK's Buttons under them, and on the
      // one in the box-none view, press each.
      'gtk-buttons': [...click(400, 113), ...click(400, 185), ...click(640, 185)],
    },
  ),
  ...screen(
    'PointerEvents',
    {},
    {
      // Primary clicks on the inner view, then on the outer one only.
      '': [...click(96, 84), ...click(220, 128)],
      // A secondary click on the inner view: no click event.
      secondary: rightClick(96, 84),
      // A press and release that moved in between, as pointer events report
      // it.
      drag: drag([80, 80], [100, 90]),
    },
  ),
  // A drag moves a box through the responder system.
  ...screen('Drag', {}, {'': drag([60, 60], [360, 260])}),
  // The pointer over each box in turn, then off them.
  ...screen(
    'Hover',
    {},
    {
      '': [
        move(72, 72),
        'until Hover: #e01b24 in',
        move(184, 72),
        'until Hover: #33d17a in',
        move(296, 72),
        'until Hover: #3584e4 in',
        'screenshot',
        move(600, 400),
        'until Hover: #3584e4 out',
        'screenshot hover-leave',
      ],
    },
  ),
  // What assistive technologies read of tooltips: the name of the button
  // without another, and the description of those without a hint. Then the
  // pointer resting on that button, and on the plain view, each of which
  // shows its tooltip once GTK's hover delay, half a second, has passed.
  ...screen(
    'Tooltips',
    {},
    {
      '': ['screenshot', 'tree'],
      button: [move(138, 41), wait(1000), 'screenshot'],
      view: [move(72, 118), wait(1000), 'screenshot'],
    },
  ),
  // A switch, as GTK's own theme styles it, and a person's clicks on it,
  // which GTK takes from the surface: on, off, then on again.
  ...screen(
    'Controls',
    {},
    {
      gtk: ['screenshot', 'tree'],
      toggle: [...click(44, 44), wait(500), ...click(44, 44), wait(500), ...click(44, 44)],
    },
  ),
  // GTK's widgets in libadwaita's style, and the color scheme set through
  // its style manager.
  ...screen('Controls', {app: 'adwaita'}, {adwaita: []}),
  // Real GtkButtons, as GTK's own theme styles them.
  ...screen(
    'Buttons',
    {},
    {
      gtk: [],
      // The pointer over the colored button, which GTK's own theme gives no
      // feedback for a color of the app's.
      'colored-hover-gtk': [move(286, 41), 'screenshot'],
    },
  ),
  // As libadwaita styles them; a person's clicks on React Native's and the
  // package's, and keys, which GTK handles.
  ...screen(
    'Buttons',
    {app: 'adwaita'},
    {
      adwaita: ['screenshot', 'tree'],
      input: [...click(50, 40), ...click(50, 86)],
      keyboard: keys('Tab', 'Return'),
      // The pointer over the colored button, which libadwaita lightens, as it
      // does a suggested one.
      'colored-hover-adwaita': [move(290, 41), 'screenshot'],
    },
  ),
];
