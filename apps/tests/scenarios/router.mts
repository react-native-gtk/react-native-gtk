// File-based routing on the Adwaita navigators: what its layouts and pages
// show, and a person's clicks on its links and rows. How it navigates is in
// the conformance cases (RouterConformance), which check where each
// navigation leads. Coordinates are documented in each route, or here.

import {click, keys, move, resize, text, wait} from '../harness/input.mts';
import {WEBSITE_WINDOW, screen} from '../harness/scenario.mts';

// The pointer away in the music app's sidebar, at (100, 550), once the
// overlay scrollbar it showed passing over a page has faded, which nothing
// logs, as the scroll scenarios wait for it.
const AWAY_IN_SIDEBAR = [move(100, 550), wait(4000)];

export const ROUTER_SCENARIOS = [
  ...screen(
    'Router',
    {},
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
  ...screen('RouterConformance', {}, {'': ['until Router conformance: done']}),
  // A page that throws while rendering: the router's error page in its stack
  // page, under its header, then the page, repaired, once tried again.
  ...screen(
    'RouterErrors',
    {},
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
  // The music app the website's home page shows, at scale 2, as on a
  // high-density screen, in a window, with its corners and edges, playing Field Notes once its cover is clicked:
  // light and dark, in a narrow window, where its sidebar is a page of its
  // own, and an agent playing another album.
  ...screen('RouterHome', WEBSITE_WINDOW, {
    '': [...click(571, 151)],
    dark: {colorScheme: 'dark', steps: [...click(571, 151)]},
    narrow: {
      steps: [...resize(390, 600), ...click(195, 108), ...click(101, 390)],
    },
    'narrow-dark': {
      colorScheme: 'dark',
      steps: [...resize(390, 600), ...click(195, 108), ...click(101, 390)],
    },
    // What the home page shows an agent has done: Night Bus playing once
    // it clicks its cover, and what a screen reader reads of it.
    agent: [...click(711, 151), 'screenshot router-home-agent', 'tree router-home-agent'],
    'agent-dark': {
      colorScheme: 'dark',
      steps: [...click(711, 151), 'screenshot router-home-agent-dark'],
    },
    // The Morning Run mix, its songs in a boxed list, which the home page
    // shows as GNOME's look, playing once Play is pressed.
    mix: [...click(100, 334), ...click(436, 168), ...AWAY_IN_SIDEBAR],
    'mix-dark': {
      colorScheme: 'dark',
      steps: [...click(100, 334), ...click(436, 168), ...AWAY_IN_SIDEBAR],
    },
  }),
  // The app `npm create react-native-gtk` makes, which the website's quick
  // start shows, in a window 600 by 420, at scale 2, light and dark; and its
  // Open Details, centered at (300, 277), hovered; and the details it opens,
  // pressed, or reached with Tab and pressed with Space.
  ...screen(
    'RouterTemplate',
    {...WEBSITE_WINDOW, before: resize(600, 420)},
    {
      '': [],
      dark: {colorScheme: 'dark', steps: []},
      hover: [move(300, 277)],
      details: click(300, 277),
      keyboard: keys('Tab', 'space'),
    },
  ),
  // The apps the API reference shows on the navigators' pages, at scale 2,
  // light and dark: a note opened in a stack, recipes in tabs, and albums beside a
  // sidebar.
  ...['ReferenceStack', 'ReferenceTabs', 'ReferenceSidebar'].flatMap(name =>
    screen(name, {scale: 2}, {'': [], dark: {colorScheme: 'dark', steps: []}}),
  ),
  // The home page's music app launched with a URL of its scheme, which
  // starts it at the page the URL names: Playlists.
  ...screen('RouterOpened', {opened: ['rngtk-test://playlists']}, {'': []}),
  // A sidebar as the root layout, with rows only for its pages, not a
  // message; a pick there, and the message, from the page beside it.
  ...screen('RouterSidebar', {}, {'': [], pick: click(100, 116), message: click(304, 90)}),
  // A sidebar of the app's own, a list of chats, as the root layout: its rows
  // Alice, Bob, Carol and Saved at y 70, 108, 146 and 184, and a pick there.
  ...screen('RouterSidebarContent', {}, {'': [], pick: click(100, 108)}),
  // Collapsed: the chat a pick shows, the sidebar again from its back button
  // at (24, 23), and the same chat picked again; and the saved messages, a
  // page without params, picked again.
  ...screen(
    'RouterSidebarContentCollapsed',
    {},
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
  ...screen('RouterPlain', {}, {'': [], other: click(104, 44), 'not-found': click(288, 44)}),
  // Several windows, each with a router of its own: the first note, opened in
  // a second window over the middle of the first, which navigates on its own,
  // as the first window's buttons, above it, still show; and the router the
  // module exports, which acts on the active window. No root layout, so no
  // header bar, and the windows have no title bar, as the tests app's.
  ...screen(
    'RouterWindows',
    {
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
  ...screen('RouterStart', {}, {'': []}),
  // Tabs as the root layout: its pages, a person's click on a tab, and not
  // the router's +not-found, which shows once navigated to.
  ...screen('RouterTabs', {}, {'': [], tab: click(462, 23), 'not-found': click(104, 90)}),
];
