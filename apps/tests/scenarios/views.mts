// Views and what they show: styles, effects, transforms, images, text from
// the network, animations, and what the platform's modules and the linked
// packages answer. Coordinates are documented in each screen.

import {click, drag, keys, open, wait} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// What the Components screen causes: the exports that throw, which it lists.
const THROWING_EXPORTS = [
  "'Clipboard' could not be found",
  "'DevMenu' could not be found",
  'ProcessedError {',
];

export const VIEWS_SCENARIOS = [
  ...screen(
    'Views',
    {},
    {
      '': [],
      // Started as the desktop starts an app with DBusActivatable: as its
      // D-Bus service, which the desktop's Activate call opens.
      'dbus-activation': {
        dbusActivated: true,
        steps: [],
      },
    },
  ),
  ...screen('Shadows', {}, {'': []}),
  ...screen('Effects', {}, {'': []}),
  ...screen(
    'Transforms',
    {},
    {
      '': [],
      // Inside each button's transformed shape, then inside its untransformed
      // frame but outside the shape.
      press: [...click(475, 410), ...click(570, 410), ...click(365, 365), ...click(530, 370)],
      // The card turns over, on the native driver: its back shows, unmirrored,
      // and its front does not.
      flip: [...click(730, 410), 'until Transforms: card turned'],
    },
  ),
  // Every image loaded or failed.
  ...screen('Images', {}, {'': ['until Images: done']}),
  // Video players, played with GStreamer: one in views of each size and fit,
  // an error, an end and a loop, a seek, a player that moves to another view
  // as it is, and one that is released, and what assistive technologies read.
  ...screen(
    'Videos',
    // The looping clip.
    {moving: [[576, 200, 160, 90]]},
    {
      '': ['until Videos: done'],
      seek: ['until Videos: done', ...click(74, 346), 'until Videos: seeked'],
      move: ['until Videos: done', ...click(74, 346), 'until Videos: seeked', ...click(74, 388)],
      release: ['until Videos: done', ...click(74, 430)],
      accessibility: ['until Videos: done', 'tree'],
    },
  ),
  // What players do as they play: from the network, replaced, again after
  // their end, seeking, at another rate, without time updates, released, and
  // in Strict Mode.
  ...screen('VideoPlayback', {}, {'': ['until Video playback: done']}),
  // The HTTP cache: what it keeps, what it doesn't, and what it revalidates.
  ...screen('NetworkCache', {}, {'': ['until Network cache: done']}),
  // More images from a server than it has connections to it, and a request
  // after them, which waits for nothing once the images are done.
  ...screen('ManyImages', {}, {'': ['until Many images: done']}),
  // What XMLHttpRequest, fetch and WebSocket send and get, from the harness's
  // server.
  ...screen('Network', {}, {'': ['until Network: done']}),
  ...screen('Components', {expectedErrors: THROWING_EXPORTS}, {'': []}),
  // A native component no package registers: shown as unimplemented, with
  // its child, and logged.
  ...screen(
    'UnimplementedComponent',
    {expectedErrors: ['No package registers the native component RNGtkTestsUnregistered']},
    {'': []},
  ),
  // The locale I18nManager reports: none in the tests' C.UTF-8, and the
  // first of the person's languages, without its codeset and modifier.
  ...screen('Locale', {}, {'': [], language: {languages: 'sr_RS.UTF-8@latin:sr:en', steps: []}}),
  // Forced right to left, and reloaded, as an app does with I18nManager: the
  // views lay out from the right, and GTK's widgets in them mirror.
  ...screen(
    'RightToLeft',
    {dev: true, before: [...click(144, 44), 'until Right-to-left screen: shown']},
    {
      '': ['screenshot', 'tree'],
      // Tab goes from the right, and the left arrow key on from there.
      focus: [...keys('Tab', 'Left'), 'screenshot'],
      // An item added at the end, on the left, leaves what shows in place.
      add: [...click(726, 379), 'screenshot'],
      // One added at the start, on the right, does too, where the scroll view
      // keeps its items in place.
      prepend: [...click(358, 487), 'screenshot'],
      // The vertical scroll view's scrollbar is on its left, which leaves it
      // room there.
      'classic-scrollbars': {overlayScrolling: false, steps: ['screenshot']},
      // Dragged left, the horizontal scrollbar scrolls left.
      'drag-scrollbar': {
        overlayScrolling: false,
        steps: [...drag([566, 404], [516, 404]), 'screenshot'],
      },
    },
  ),
  // What Platform reports of GTK and the system.
  ...screen('Platform', {}, {'': []}),
  // Linking, as the app launches without a URL; then with a URL and a file,
  // which the screen shows as the initial URL and a url event, from its
  // command line and from the desktop, which then opens another URL with
  // the running app.
  ...screen(
    'Linking',
    {},
    {
      '': ['until Linking: 0 opened'],
      opened: {
        opened: ['rngtk-test:notes/1', '/notes.txt'],
        steps: [
          'until Linking: 1 opened',
          'screenshot',
          ...open('rngtk-test:notes/2?from=files'),
          'until Linking: 2 opened',
          'screenshot linking-opened-again',
        ],
      },
      'opened-dbus': {
        dbusActivated: true,
        opened: ['rngtk-test:notes/1', '/notes.txt'],
        steps: ['until Linking: 1 opened', 'screenshot linking-opened'],
      },
    },
  ),
  // Animations with the native driver: as the screen starts, after a press,
  // and as a list scrolls.
  ...screen(
    'Animations',
    {before: ['until Animations: started ones ended']},
    {
      '': [],
      press: [...click(80, 304), 'until Animations: press ended'],
      scroll: click(500, 44),
    },
  ),
  // LayoutAnimation: a box that moves over 30 seconds is on its way, not yet
  // where it goes, as its path is left out; then a box that moves and one
  // that fades in, once the animation has ended.
  ...screen(
    'LayoutAnimation',
    {},
    {
      slow: {moving: [[24, 96, 496, 48]], steps: [...click(104, 44), 'screenshot']},
      '': [...click(280, 44), 'until LayoutAnimation: ended'],
    },
  ),
  // The tests' native package, which the app links, with the application's
  // signals, and its shutdown, once React Native has stopped, with GTK still
  // running; then its component, clicked twice.
  ...screen(
    'LinkedPackage',
    {},
    {
      '': {expectedLog: ['TestPackage: shutdown, with GTK at work'], steps: []},
      component: [...click(104, 44), wait(500), ...click(104, 44)],
    },
  ),
  // The file system package: the app's directories, and directories made in
  // them.
  ...screen('FileSystem', {}, {'': []}),
  // Files: reading, writing, copying and moving them, and what goes wrong.
  ...screen('Files', {}, {'': ['until Files: done']}),
  // SQLite's databases and its key-value store; then transactions, one kept
  // and one undone, pressed.
  ...screen(
    'SQLite',
    {},
    {
      '': ['until SQLite: done'],
      transactions: [
        'until SQLite: done',
        ...click(55, 40),
        'until SQLite: Add:',
        ...click(130, 40),
        'until SQLite: Fail:',
      ],
    },
  ),
];
