// libadwaita's navigation, and the navigators on it: navigation views,
// stacks, view stacks, tabs and sidebars, with a person's clicks and keys.
// Coordinates are documented in each screen, or here.

import {click, keys, resize} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// The back button of a navigation view's page.
const BACK: [number, number] = [23, 23];

export const NAVIGATION_SCENARIOS = [
  ...screen(
    'Navigation',
    {},
    {
      // A navigation view: its first page, then the second, which the first's
      // button pushes, hiding the first from assistive technologies; then the
      // user pops the second page with its back button, and the page reports
      // it.
      '': ['screenshot', 'tree'],
      push: [
        ...click(104, 90),
        'screenshot',
        'tree',
        ...click(...BACK),
        'screenshot navigation-back',
      ],
      // Pushed twice, then popped from JavaScript, back to the second page.
      pop: [...click(104, 90), ...click(104, 154), ...click(104, 90)],
      // The third page popped with Escape, once the focus is in it.
      escape: [...click(104, 90), ...click(104, 154), ...keys('Tab', 'Escape')],
      // From the keyboard: Return pushes the second page, whose first button
      // takes the focus, then the third, from the second's second button, and
      // pops the third from JavaScript, which gives that button the focus
      // back.
      focus: [
        ...keys('Tab'),
        'until Navigation: push 1 focused',
        ...keys('Return'),
        'until Navigation: pop 2 focused',
        ...keys('Tab'),
        'until Navigation: push 2 focused',
        ...keys('Return'),
        'until Navigation: pop 3 focused',
        ...keys('Return'),
        'until Navigation: push 2 focused',
      ],
    },
  ),
  ...screen(
    'Stack',
    {},
    {
      // A stack navigator on a navigation view: its first screen, then a
      // note, which the first screen's button opens; then a second note, from
      // which the user goes back with its back button, which pops its route.
      '': ['screenshot', 'tree'],
      push: [
        ...click(104, 90),
        'screenshot',
        ...click(104, 90),
        ...click(...BACK),
        'screenshot stack-back',
      ],
      // A note goes back from JavaScript.
      'go-back': [...click(104, 90), ...click(104, 154)],
      // A note that prevents going back, which hides its back button, and
      // keeps it from going back from JavaScript.
      prevented: [...click(104, 90), ...click(104, 218), ...click(104, 154)],
    },
  ),
  ...screen(
    'ViewStack',
    {},
    {
      // A view stack, with a view switcher in its header bar, which shows
      // Archive's icon of the icons package.
      '': ['screenshot', 'tree'],
      // The user switches to Sent from the switcher, and the view stack shows
      // it, as it follows the switches, or shows the inbox again, as it does
      // not.
      switch: click(399, 23),
      ignored: [...click(104, 90), ...click(399, 23)],
      // The view switcher bar at the bottom, from which the user switches to
      // Archive.
      bar: [...click(104, 154), ...click(503, 577), 'screenshot', 'tree'],
    },
  ),
  ...screen(
    'Tabs',
    {},
    {
      // A tab navigator, with its tabs in the header bar, from which the user
      // switches to Sent, or not to the archive, which the inbox locks.
      '': ['screenshot', 'tree'],
      switch: click(399, 23),
      prevented: [...click(104, 90), ...click(522, 23)],
      // Too narrow for the tabs in the header bar, which are below the
      // screens.
      narrow: {textScale: 1.5, steps: []},
    },
  ),
  ...screen(
    'Sidebar',
    {},
    {
      // A sidebar navigator, its sidebar beside the screen it shows, with
      // Inbox at (100, 73), Sent at (100, 117) and Archive at (100, 203), and
      // the inbox's button at (304, 90).
      '': ['screenshot', 'tree'],
      pick: click(100, 117),
      prevented: [...click(304, 90), ...click(100, 203)],
      // Collapsed on a narrow window: the sidebar, as a page, then the screen
      // picked there with the keyboard, then back to the sidebar with Escape;
      // and the one focused already, picked. The desktop shell places the
      // window where it likes, which keys don't mind.
      collapsed: {
        windowed: true,
        steps: [
          ...resize(360, 500),
          'screenshot',
          ...keys('Tab', 'Down', 'Return'),
          'screenshot sidebar-collapsed-pick',
          ...keys('Escape'),
          'screenshot sidebar-collapsed-back',
        ],
      },
      'collapsed-focused': {windowed: true, steps: [...resize(360, 500), ...keys('Tab', 'Return')]},
    },
  ),
  // A sidebar navigator's screen with a bar below its header bar, raised with
  // it over the content, and a bottom bar; then its options hide the bars, and
  // extend the content under them, where the flat bottom bar is clear.
  ...screen('SidebarTopBar', {}, {'': [], hidden: click(272, 133), extended: click(380, 133)}),
  // A view switcher sidebar with what it shows above and below its rows, and
  // a person's clicks on the button below them, which adds a row between
  // them. The sidebar's rows end at x 254, inside its margins, as do the
  // slots, whose button, New Folder, is at (129, 188).
  ...screen(
    'SidebarSlots',
    {},
    {
      '': ['screenshot', 'tree'],
      add: [...click(129, 188), ...click(129, 232), ...click(100, 182)],
    },
  ),
  // A split view's sidebar at the width its props give it: 0.4 of the
  // screen's, 320, then, on a narrower window, its minimum, 300.
  ...screen('SidebarWidth', {}, {'': [], minimum: {windowed: true, steps: resize(600, 500)}}),
];
