// File-based routing on the Adwaita navigators: what its layouts and pages
// show, and a person's clicks on its links and rows. How it navigates is in
// the conformance cases (RouterConformance), which check where each
// navigation leads. Coordinates are documented in each route, or here.

import {click, keys, text} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

export const ROUTER_SCENARIOS = [
  ...screen(
    'Router',
    {app: 'adwaita'},
    {
      // The first page, in tabs in a stack.
      '': [],
      // A tab, by its link.
      tab: click(656, 90),
      // A tab only navigating leads to, which it shows while in focus.
      'hidden-tab': click(104, 154),
      // A dynamic route, with a title of its own.
      dynamic: click(104, 90),
      // A Link as text.
      'text-link': click(39, 208),
      // The same Link from the keyboard: Tab to it, the tenth stop, after the
      // eight buttons, which the tree shows focused, then Enter.
      'text-link-keyboard': [
        ...keys(...Array(10).fill('Tab')),
        'tree router-text-link-focused',
        ...keys('Return'),
        'screenshot',
      ],
      // Its links, buttons and rows as assistive technologies see them.
      accessibility: ['tree'],
      // What matches nothing, in the router's own page.
      'not-found': click(288, 154),
      // A Redirect replaces its page, here with the tabs on the Settings tab.
      redirect: click(472, 154),
      // A layout's Slot around its page, then the next page, by a relative
      // href.
      slot: [...click(656, 154), 'screenshot', ...click(104, 130), 'screenshot router-slot-other'],
    },
  ),
  // How the router navigates, case by case: the screen logs each case that
  // fails as an error, which fails the scenario, then that it is done, and
  // shows how many passed.
  ...screen('RouterConformance', {app: 'adwaita'}, {'': ['until Router conformance: done']}),
  // A page that throws while rendering: the router's error page in its stack
  // page, under its header, then the page, repaired, once tried again.
  ...screen(
    'RouterErrors',
    {app: 'adwaita'},
    {
      '': {
        // React reports what the boundary caught, which the host logs as a
        // non-fatal exception, its message on the lines below.
        expectedErrors: ['The note could not be read', 'ProcessedError {'],
        // The note, at (104, 90); then Repair, in the header at (713, 22), and
        // Try Again, at (399, 373).
        steps: [
          ...click(104, 90),
          'screenshot',
          ...click(713, 22),
          ...click(399, 373),
          'screenshot router-errors-retried',
        ],
      },
    },
  ),
  // The app the website's home page shows, light and dark, and a person
  // searching its notes.
  ...screen(
    'RouterHome',
    {app: 'adwaita'},
    {'': [], dark: {colorScheme: 'dark', steps: []}, search: [...click(500, 87), ...text('id')]},
  ),
  // The apps the API reference shows on the navigators' pages, at scale 2,
  // light and dark: a note opened in a stack, recipes in tabs, and albums beside a
  // sidebar.
  ...['ReferenceStack', 'ReferenceTabs', 'ReferenceSidebar'].flatMap(name =>
    screen(name, {app: 'adwaita', scale: 2}, {'': [], dark: {colorScheme: 'dark', steps: []}}),
  ),
  // That app launched with a URL of its scheme, which starts it at the page
  // the URL names: Starred.
  ...screen('RouterOpened', {app: 'adwaita', opened: ['rngtk-test://starred']}, {'': []}),
  // A sidebar as the root layout, with rows only for its pages, not a
  // message; a pick there, and the message, from the page beside it.
  ...screen(
    'RouterSidebar',
    {app: 'adwaita'},
    {'': [], pick: click(100, 116), message: click(304, 90)},
  ),
  // A sidebar of the app's own, a list of chats, as the root layout: its rows
  // Alice, Bob, Carol and Saved at y 70, 108, 146 and 184, and a pick there.
  ...screen('RouterSidebarContent', {app: 'adwaita'}, {'': [], pick: click(100, 108)}),
  // Collapsed: the chat a pick shows, the sidebar again from its back button
  // at (24, 23), and the same chat picked again; and the saved messages, a
  // page without params, picked again.
  ...screen(
    'RouterSidebarContentCollapsed',
    {app: 'adwaita'},
    {
      '': [],
      pick: [
        ...click(100, 108),
        'screenshot',
        ...click(24, 23),
        'screenshot router-sidebar-content-collapsed-back',
        ...click(100, 108),
        'screenshot router-sidebar-content-collapsed-again',
      ],
      'again-saved': [...click(100, 184), ...click(24, 23), ...click(100, 184)],
    },
  ),
  // No root layout, so no header bar: a page, another, and its own
  // +not-found.
  ...screen(
    'RouterPlain',
    {app: 'adwaita'},
    {'': [], other: click(104, 44), 'not-found': click(288, 44)},
  ),
  // Several windows, each with a router of its own: the first note, opened in
  // a second window over the middle of the first, which navigates on its own,
  // as the first window's buttons, above it, still show; and the router the
  // module exports, which acts on the active window.
  ...screen(
    'RouterWindows',
    {
      app: 'adwaita',
      windowed: true,
      before: [...click(104, 44), 'until RouterWindows: note 1'],
    },
    {
      '': ['screenshot', 'window w2', 'screenshot router-windows-note'],
      next: [
        'window w2',
        ...click(104, 44),
        'until RouterWindows: note 2',
        'screenshot',
        'window main',
        'screenshot router-windows',
      ],
      'active-push': [
        'window w2',
        ...click(288, 44),
        'screenshot',
        'window main',
        'screenshot router-windows',
      ],
    },
  ),
  // Starting at a page, whose Redirect happens before the container is ready.
  ...screen('RouterStart', {app: 'adwaita'}, {'': []}),
  // Tabs as the root layout: its pages, a person's click on a tab, and not
  // the router's +not-found, which shows once navigated to.
  ...screen(
    'RouterTabs',
    {app: 'adwaita'},
    {'': [], tab: click(462, 23), 'not-found': click(104, 90)},
  ),
];
