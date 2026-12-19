// The desktop's settings and the window: its size, the color scheme, the
// theme's colors and fonts, text scaling, icons, and what assistive
// technologies read. Coordinates are documented in each screen.

import {
  activate,
  cancelFileChooser,
  changeSettings,
  chooseFiles,
  click,
  keys,
  lowMemoryWarning,
  move,
  pressNotification,
  resize,
  text,
  wait,
} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// The tests app's data directory, in its home, as a file dialog shows it.
const DATA = '~/.local/share/io.github.react_native_gtk.Tests';

// A point beside the app window screen's buttons, where none shows the
// pointer over it, as in the window it opens with.
const AWAY_FROM_BUTTONS = move(400, 300);

export const DESKTOP_SCENARIOS = [
  ...screen(
    'Window',
    {},
    {
      '': [],
      'large-text': {textScale: 1.25, steps: []},
      // The window resized, which lays the surface out at its new size.
      resized: {windowed: true, steps: resize(500, 400)},
      // The window at the size the app's app.json opens it at, then resized
      // below the minimum size it gives, which it stops at.
      'app-size': {windowed: true, steps: []},
      'minimum-size': {windowed: true, steps: resize(200, 150)},
    },
  ),
  // The system's warnings that memory is low, at two levels, each of which
  // AppState sends, and which empty the image cache.
  ...screen(
    'MemoryWarning',
    {},
    {
      '': [
        'until Memory: ready',
        ...lowMemoryWarning('low'),
        'until Memory warnings: 1, image cache: none',
        ...lowMemoryWarning('critical'),
        'until Memory warnings: 2, image cache: none',
      ],
    },
  ),
  // The window from JavaScript, at its own size: maximized and back, full
  // screen and back, and retitled; and closed, or the app quit, which end it as
  // the close button does. Not minimized: the automation tool's desktop ignores it. Its
  // buttons' centers, from (50, 82) below its title bar, one every 48; full
  // screen, without the title bar, 38 higher.
  ...screen(
    'AppWindow',
    {windowed: true},
    {
      '': [],
      maximized: [...click(50, 82), 'until AppWindow: maximized true'],
      unmaximized: [
        ...click(50, 82),
        'until AppWindow: maximized true',
        ...click(50, 130),
        'until AppWindow: maximized false',
        AWAY_FROM_BUTTONS,
        'screenshot app-window',
      ],
      fullscreen: [
        ...click(50, 178),
        'until AppWindow: maximized false, fullscreen true',
        'screenshot',
        ...click(50, 188),
        'until AppWindow: maximized false, fullscreen false',
        AWAY_FROM_BUTTONS,
        'screenshot app-window',
      ],
      title: click(50, 322),
      // Closed as its close button closes it, or quit, which ends the app.
      closed: {exits: true, steps: ['screenshot app-window', ...click(50, 370)]},
      quit: {exits: true, steps: ['screenshot app-window', ...click(50, 418)]},
    },
  ),
  // Several windows, at their own sizes: a second one opened over the middle
  // of the main window, as the screen has no room beside it, which each keep
  // their own state, and take input while the other shows an alert. Either
  // closes, and the app goes on with the other; both, and it ends. GNOME
  // Shell's "New Window" opens another. The buttons' centers, from (50, 145)
  // below the title bar, one every 48: Open, Close, Alert and Press; the
  // second window covers the main one's from (120, 60) to (520, 420).
  // A window's surface stops as it closes, and the others' as the app ends
  // just after: React Native's leak checker, in development builds, checks a
  // surface as the next stops, before React has unmounted it.
  ...screen(
    'Windows',
    {
      windowed: true,
      before: [...click(50, 145), 'until Windows Second: mounted'],
      expectedErrors: ['[LeakChecker] Surface with id: '],
    },
    {
      '': ['screenshot', 'window w2', 'screenshot windows-second'],
      'close-second': [
        'window w2',
        ...click(50, 193),
        'until Windows Second: unmounted',
        'window main',
        ...click(50, 289),
        'until Windows Main: pressed 1',
        'screenshot',
      ],
      // The second is the main window then.
      'close-main': [
        ...click(50, 193),
        'until Windows Main: unmounted',
        ...click(50, 289),
        'until Windows Second: pressed 1',
        'screenshot',
      ],
      'close-both': {
        exits: true,
        steps: [
          'screenshot windows',
          'window w2',
          ...click(50, 193),
          'until Windows Second: unmounted',
          'window main',
          ...click(50, 193),
        ],
      },
      // libadwaita's alert dialog, modal in the second window only: the main
      // window, whose buttons show left of the second, still takes input.
      // The main window, which the click raised over the second, closes then,
      // and the alert's OK, 264 by 44 from (68, 193), dismisses it, as closing
      // the window would first close the alert, not the window.
      alert: {
        // Which libadwaita's alert dialog, at the second window's width,
        // warns about as its breakpoint applies.
        expectedErrors: ['called gtk_widget_queue_resize() during size_allocate()'],
        steps: [
          'window w2',
          ...click(50, 241),
          // Until the Alert button's hover, under the pointer, has faded.
          wait(500),
          'screenshot',
          'window main',
          ...click(50, 289),
          'until Windows Main: pressed 1',
          'screenshot windows-alert-main',
          ...click(50, 193),
          'until Windows Main: unmounted',
          'window w2',
          ...click(200, 215),
          wait(500),
        ],
      },
      // The focus back in the main window, right of the second: the app
      // stays active.
      'app-state': [...click(600, 300), 'screenshot'],
      'new-window': [
        ...activate('new-window'),
        'until Windows Main: mounted',
        'window w3',
        'screenshot',
      ],
    },
  ),
  // The window's title bar, which shows until a TitleBar or a header bar
  // hides it, and hides in full screen: a bare screen's, and what assistive
  // technologies read; a hidden TitleBar mounting, then unmounting; one that
  // shows the title bar mounted after it, which wins, then unmounting, which
  // leaves it hidden; a new window, whose title bar is its own; a header bar
  // showing, which hides it in the same frame, so the window never shows
  // both, then going, which shows it again; and a header bar in a dialog,
  // which leaves it.
  ...screen(
    'TitleBar',
    {windowed: true},
    {
      '': ['screenshot', 'tree'],
      hidden: [
        ...click(104, 436),
        'screenshot',
        'tree',
        ...click(104, 436),
        'screenshot title-bar',
      ],
      stacked: [
        ...click(104, 436),
        ...click(288, 436),
        'screenshot',
        ...click(288, 436),
        'screenshot title-bar-hidden',
      ],
      window: [...click(104, 436), ...click(472, 436), 'window w2', 'screenshot'],
      'header-bar': [
        ...click(104, 380),
        'screenshot',
        'tree',
        ...click(104, 380),
        'screenshot title-bar',
      ],
      dialog: [...click(288, 380), 'screenshot', ...keys('Escape'), wait(500)],
    },
  ),
  // Text typed just before the window closes, with no wait between, which the
  // app saves to a file as it goes to the background, with the window hidden,
  // before it ends; and text the session ends with, at logout, with the window
  // shown, which the app holds off until it has saved it. The portal's signal
  // comes ahead of input the app has yet to read, so the text shows first.
  ...screen(
    'Closing',
    {before: [...click(174, 42), 'screenshot closing'], expectedLog: ['Closing: saved "draft."']},
    {'': text('draft'), logout: {logout: true, steps: [...text('draft'), 'screenshot']}},
  ),
  ...screen(
    'Appearance',
    {},
    {
      '': [],
      // Dark, chosen in the app, through libadwaita's style manager.
      chosen: click(182, 44),
      // A desktop that prefers dark: the app starts dark, and follows it
      // again after choosing light, then the system's.
      dark: {
        colorScheme: 'dark',
        steps: [
          'screenshot',
          ...click(74, 44),
          ...click(290, 44),
          'screenshot appearance-chosen-system',
        ],
      },
      // The desktop turning dark while the app runs, which it follows, as
      // it does starting dark.
      'desktop-dark': [...changeSettings({colorScheme: 'dark'}), 'screenshot appearance-dark'],
    },
  ),
  // Text in another interface font, as the app starts with it, and as the
  // desktop changes to it while the app runs, which must look the same: the
  // text measured and laid out again, and drawn, in the new font; and still
  // once React renders again, typing in the input.
  ...screen(
    'DesktopFont',
    {},
    {
      '': [],
      mono: {fontName: 'Adwaita Mono 11', steps: []},
      changed: [
        'screenshot desktop-font',
        ...changeSettings({fontName: 'Adwaita Mono 11'}),
        'screenshot desktop-font-mono',
        ...click(174, 138),
        ...text('!'),
        'screenshot desktop-font-mono-typed',
      ],
      'mono-typed': {fontName: 'Adwaita Mono 11', steps: [...click(174, 138), ...text('!')]},
    },
  ),
  // What assistive technologies read, then after pressing Save, which a live
  // region announces and which makes Help a link, the checkbox, which checks
  // it, and Announce, which announces.
  ...screen(
    'Accessibility',
    {},
    {
      '': ['screenshot', 'tree'],
      press: [...click(104, 40), ...click(104, 160), ...click(480, 280), 'screenshot', 'tree'],
    },
  ),
  // The portals package's notifications, on the automation tool's portal: none, one
  // added, one replaced where it was, one withdrawn, one the portal refuses,
  // and one added on a desktop without a portal.
  ...screen(
    'Portals',
    {},
    {
      '': ['screenshot', 'desktop'],
      add: [...click(50, 40), 'screenshot', 'desktop'],
      replace: [...click(50, 40), ...click(50, 132), ...click(50, 86), 'desktop'],
      remove: [...click(50, 40), ...click(50, 132), ...click(50, 178), 'desktop'],
      refused: [...click(50, 224), 'screenshot', 'desktop'],
      'no-portal': {portal: false, steps: [...click(50, 40), 'screenshot']},
      'default-button': click(50, 316),
      // What the user pressed: the notification itself, which the desktop
      // withdraws, its button, and a press before the app listens, which
      // comes once it does.
      'press-default': [
        ...click(50, 270),
        ...click(50, 362),
        ...pressNotification('chat-42'),
        'screenshot',
        'desktop',
      ],
      'press-button': [
        ...click(50, 270),
        ...click(50, 362),
        ...pressNotification('chat-42', 'Mark as read'),
        'screenshot',
      ],
      'press-before-listening': [
        ...click(50, 270),
        ...pressNotification('chat-42', 'Mark as read'),
        ...click(50, 362),
        'screenshot',
      ],
    },
  ),
  // The file system package's file dialogs, through the desktop's
  // FileChooser portal: what the app asks for, and what it gets once the
  // user chooses, or cancels.
  ...screen(
    'FilePicker',
    {before: ['until File picker: ready']},
    {
      open: [
        ...click(50, 40),
        'desktop',
        ...chooseFiles(`${DATA}/notes.txt`),
        'until File picker: Open:',
        'screenshot',
      ],
      // Cancelled once it shows, as a person sees it first: GTK's own file
      // chooser, which its portal's dialog keeps, fails to finish loading
      // when it is cancelled in the moment it opens.
      cancel: [
        ...click(50, 40),
        'desktop file-picker-open',
        ...cancelFileChooser(),
        'until File picker: Open:',
        'screenshot',
      ],
      'open-many': [
        ...click(50, 86),
        'desktop',
        ...chooseFiles(`${DATA}/notes.txt`, `${DATA}/todo.txt`),
        'until File picker: Open many:',
        'screenshot',
      ],
      'open-directory': [
        ...click(50, 132),
        'desktop',
        ...chooseFiles(`${DATA}/projects`),
        'until File picker: Open directory:',
        'screenshot',
      ],
      save: [
        ...click(50, 178),
        'desktop',
        ...chooseFiles(`${DATA}/report.md`),
        'until File picker: Save:',
        'screenshot',
      ],
    },
  ),
  // More colors, one after the other, than a stylesheet should keep: it ends
  // showing the last ones, with earlier ones still in use.
  ...screen('IconColors', {}, {'': ['until Icon colors: done']}),
  // Theme colors, in libadwaita, light and dark; a change of color scheme
  // while running, which must look as starting in it does, and back.
  ...screen(
    'PlatformColors',
    {},
    {
      '': [],
      dark: {colorScheme: 'dark', steps: []},
      // libadwaita's high-contrast colors, which its stylesheet changes
      // little, and the accent, in dark.
      'high-contrast-dark': {colorScheme: 'dark', highContrast: true, steps: []},
      live: [
        ...click(104, 364),
        'screenshot platform-colors-dark',
        wait(500),
        ...click(104, 364),
        'screenshot platform-colors',
      ],
    },
  ),
  // libadwaita's typography, in the theme's colors and the desktop's fonts, as
  // its labels have them, in each color scheme and with Large Text, which
  // scales the line heights too.
  ...screen(
    'Typography',
    {},
    {
      '': [],
      dark: {colorScheme: 'dark', steps: []},
      'large-text': {textScale: 1.25, steps: []},
    },
  ),
  // Icons: at each size, in colors, and in tabs by the icon theme's names; in
  // a dark theme, which they follow without a color; and a person's click,
  // which moves the star to its filled state; and a tab with an icon added
  // once the theme has been read.
  ...screen(
    'Icons',
    {},
    {
      '': ['screenshot', 'tree'],
      dark: {colorScheme: 'dark', steps: []},
      state: click(104, 346),
      'late-tab': click(344, 346),
    },
  ),
  // Views GTK places, in a header bar and a status page, and an entry row a
  // boxed list holds, are where GTK drew them to React Native, as
  // measureInWindow says; and in a narrower window, where the header bar
  // centers its title again, which moves it without resizing it, and the
  // status page its button.
  ...screen(
    'PlacedViews',
    {before: ['until Placed views: measured']},
    {
      '': [],
      resized: {windowed: true, steps: resize(500, 400)},
      // Where libadwaita mirrors them.
      'right-to-left': {rightToLeft: true, steps: []},
    },
  ),
  // GTK sizing twelve views inside one another while the window resizes, every
  // half second, and JavaScript commits as fast as it can, for longer than the
  // screen churns.
  ...screen(
    'LayoutChurn',
    {},
    {
      '': {
        windowed: true,
        steps: (
          [
            [700, 500],
            [640, 420],
            [760, 520],
            [600, 400],
            [720, 480],
            [660, 440],
            [780, 540],
            [620, 410],
            [740, 500],
            [680, 450],
            [800, 600],
          ] as const
        ).flatMap(([width, height]) => [...resize(width, height), wait(500)]),
      },
    },
  ),
];
