// The screenshot tests' scenarios, which harness/run.mts runs.

import {
  BUTTON_RIGHT,
  KEY_CODES,
  chord,
  click,
  drag,
  keys,
  longPress,
  rightClick,
  tap,
  wheel,
} from './harness/input.mts';
import type {Scenario} from './harness/scenario.mts';

// The menu button screen's main menu button, and where its menu shows its
// items, once open: a point inside them, and the middle of each, top to
// bottom.
const MAIN_MENU: [number, number] = [759, 41];
const MENU_X = 700;
const MENU_ITEM_Y = [91, 123, 155, 200, 232, 277, 309];

// The context menu screen's messages, a point inside each, and where each
// one's menu shows its items, once open there: a point inside them, and the
// middle of each, top to bottom.
const RECEIVED_MESSAGE: [number, number] = [120, 56];
const RECEIVED_MENU_X = 160;
const RECEIVED_MENU_ITEM_Y = [78, 110, 155, 200];
const SENT_MESSAGE: [number, number] = [560, 144];
const SENT_MENU_X = 600;
const SENT_MENU_ITEM_Y = [166, 198, 230, 275];

// How long the chat screen's normal list takes to reach its end.
const CHAT_SETTLED_MS = 3000;
// How long the list box screen's FlatList takes to render all its chats.
const LIST_BOX_SETTLED_MS = 3000;
// How long GTK's overlay scrollbars take to fade once scrolling stops.
const SCROLLBAR_FADED_MS = 4000;

// Where the Spinner screen's spinners are, inside their outlines.
const SPINNERS: [number, number, number, number][] = [
  [41, 65, 16, 16],
  [99, 57, 32, 32],
  [157, 41, 64, 64],
  [247, 25, 96, 96],
];

// What the TextInput screen's multiline input, a GtkTextView, causes: it
// asks for another size as it wraps its text at the width GTK allocates it,
// as it does in any GTK widget.
const TEXT_VIEW_ERRORS = ['during size_allocate()'];

// What GDK says of a popup's first frames in the headless Weston.
const POPUP_ERRORS = ['gdk_frame_timings_presented'];

// Coordinates are documented in each screen.
export const SCENARIOS: Scenario[] = [
  {name: 'views', screen: 'Views'},
  {name: 'shadows', screen: 'Shadows'},
  {name: 'effects', screen: 'Effects'},
  {name: 'transforms', screen: 'Transforms'},
  // Late enough for every image to have loaded.
  {name: 'images', screen: 'Images', screenshotDelay: 3000},
  // More images from a server than it has connections to it, and a request
  // after them, which wait for nothing once the images are done.
  {name: 'many-images', screen: 'ManyImages', screenshotDelay: 3000},
  // What XMLHttpRequest, fetch and WebSocket send and get, from the harness's
  // server.
  {name: 'network', screen: 'Network', screenshotDelay: 3000},
  // The session bus starts the desktop's portal, which has no seat here.
  {
    name: 'dbus-activation',
    screen: 'Views',
    dbusActivated: true,
    // The portal service, which D-Bus starts with the app, and warns of what
    // the test's desktop lacks.
    expectedErrors: ['xdg-desktop-portal'],
  },
  // The exports the screen finds throw, without native modules yet.
  {
    name: 'components',
    screen: 'Components',
    expectedErrors: ["'DevMenu' could not be found", 'ProcessedError {'],
  },
  {
    name: 'components-press',
    screen: 'Components',
    // The first Button, the disabled one, and just outside the Pressable, in
    // its hitSlop, and beyond that.
    click: '124,40;124,88;290,44;270,44',
    expectedErrors: ["'DevMenu' could not be found", 'ProcessedError {'],
  },
  {name: 'controls', screen: 'Controls', accessibility: true},
  {name: 'alert', screen: 'Alerts', click: '104,44'},
  {name: 'alert-prompt', screen: 'Alerts', click: '104,100'},
  // OK, in the dialog.
  {name: 'alert-prompt-ok', screen: 'Alerts', click: '104,100;170,170'},
  {name: 'alert-choice', screen: 'Alerts', click: '104,44;200,110'},
  // A full-screen modal that slides up, and its events once it closes.
  {name: 'modal', screen: 'Modal', click: '104,44'},
  {name: 'modal-dismissed', screen: 'Modal', click: '104,44;104,44'},
  // A transparent modal over the screen, which takes the presses on what it
  // covers, closes with Escape, and keeps the focus in it.
  {
    name: 'modal-transparent',
    screen: 'Modal',
    click: '104,100',
    accessibility: true,
  },
  {
    name: 'modal-escape',
    screen: 'Modal',
    click: '104,100;104,156',
    focus: 'escape',
  },
  {
    name: 'modal-focus',
    screen: 'Modal',
    click: '104,100',
    focus: 'next;next;next',
  },
  // The locale I18nManager reports: none in the tests' C.UTF-8, and the
  // first of the person's languages, without its codeset and modifier.
  {name: 'locale', screen: 'Locale'},
  {name: 'locale-language', screen: 'Locale', languages: 'sr_RS.UTF-8@latin:sr:en'},
  {name: 'appearance', screen: 'Appearance'},
  {name: 'appearance-chosen', screen: 'Appearance', click: '182,44'},
  // A desktop that prefers dark: the app starts dark, and follows it again
  // after choosing light.
  {name: 'appearance-dark', screen: 'Appearance', colorScheme: 'dark'},
  {
    name: 'appearance-chosen-system',
    screen: 'Appearance',
    colorScheme: 'dark',
    click: '74,44;290,44',
  },
  // What assistive technologies read, then after pressing Save, which a live
  // region announces and which makes Help a link, the checkbox, which checks
  // it, and Announce, which announces.
  {name: 'accessibility', screen: 'Accessibility', accessibility: true},
  {
    name: 'accessibility-press',
    screen: 'Accessibility',
    click: '104,40;104,160;480,280',
    accessibility: true,
  },
  {name: 'linking', screen: 'Linking'},
  {name: 'window', screen: 'Window'},
  {name: 'window-large-text', screen: 'Window', textScale: 1.25},
  // The window resized, which lays the surface out at its new size.
  {name: 'window-resized', screen: 'Window', windowed: true, resize: '500,400'},
  // The window at the size the app's app.json opens it at, then resized
  // below the minimum size it gives, which it stops at.
  {name: 'window-app-size', screen: 'Window', windowed: true},
  {
    name: 'window-minimum-size',
    screen: 'Window',
    windowed: true,
    resize: '200,150',
  },
  // Toggles the controlled switch on, then off, then on.
  {name: 'icons-gtk', screen: 'IconsGtk'},
  // More colors, one after the other, than a stylesheet should keep: it ends
  // showing the last ones, with earlier ones still in use.
  {name: 'icons-many-colors', screen: 'IconColors', screenshotDelay: 2500},
  // Theme colors in a GTK app without libadwaita, which has fewer.
  {name: 'platform-colors-gtk', screen: 'PlatformColors'},
  {
    name: 'platform-colors-gtk-dark',
    screen: 'PlatformColors',
    colorScheme: 'dark',
  },
  // Real GtkButtons, as GTK's own theme styles them.
  {name: 'buttons-gtk', screen: 'Buttons'},
  // Real GtkMenuButtons, as GTK's own theme styles them, with the main menu
  // open.
  {
    name: 'menu-button-gtk',
    screen: 'MenuButtons',
    input: click(759, 41),
    expectedErrors: POPUP_ERRORS,
  },
  // A context menu, as GTK's own theme styles it, open at the pointer.
  {
    name: 'context-menu-gtk',
    screen: 'ContextMenus',
    input: [...rightClick(...RECEIVED_MESSAGE), 'wait 500'],
    expectedErrors: POPUP_ERRORS,
  },
  // Real GtkEntries, as GTK's own theme styles them.
  {name: 'entries-gtk', screen: 'Entries', input: ['wait 100']},
  {name: 'controls-toggle', screen: 'Controls', click: '44,44;44,44;44,44'},
  // A person's click on a GTK widget, which takes the press from the surface.
  {name: 'controls-input', screen: 'Controls', input: click(44, 44)},
  // Inside each button's transformed shape, then inside its untransformed
  // frame but outside the shape.
  {
    name: 'transforms-press',
    screen: 'Transforms',
    click: '475,410;570,410;365,365;530,370',
  },
  // The card turns over, on the native driver: its back shows, unmirrored, and
  // its front does not.
  {
    name: 'transforms-flip',
    screen: 'Transforms',
    click: '730,410',
    screenshotDelay: 1000,
  },
  {name: 'text', screen: 'Text'},
  // Selecting doesn't change how the text looks until something is selected,
  // and assistive technologies read it, with its links.
  {name: 'text-selection', screen: 'TextSelection', accessibility: true},
  // Dragging over text selects it, across a line's end.
  {
    name: 'text-selection-drag',
    screen: 'TextSelection',
    input: drag([60, 32], [200, 50]),
    accessibility: true,
  },
  // A double click selects a word, and a triple click all of it.
  {
    name: 'text-selection-word',
    screen: 'TextSelection',
    input: [...click(90, 32), ...click(90, 32)],
    accessibility: true,
  },
  {
    name: 'text-selection-all',
    screen: 'TextSelection',
    input: [...click(90, 32), ...click(90, 32), ...click(90, 32)],
  },
  // A click leaves a caret, which Shift and the arrows extend.
  {
    name: 'text-selection-keys',
    screen: 'TextSelection',
    input: [...click(60, 32), ...chord('Shift', 'Right', 'Right', 'Right', 'Right')],
    accessibility: true,
  },
  // What's selected is copied, and pastes into a text input.
  {
    name: 'text-selection-copy',
    screen: 'TextSelection',
    input: [
      ...drag([60, 32], [200, 32]),
      ...chord('Control', 'c'),
      ...click(200, 272),
      ...chord('Control', 'v'),
    ],
  },
  // The secondary button opens a menu, in a popover of its own.
  {
    name: 'text-selection-menu',
    screen: 'TextSelection',
    accessibility: true,
    input: [
      ...drag([60, 32], [200, 32]),
      'move 120 32',
      `button ${BUTTON_RIGHT} 1`,
      `button ${BUTTON_RIGHT} 0`,
      'wait 500',
    ],
    expectedErrors: POPUP_ERRORS,
  },
  // Its first item, which has the keyboard, copies.
  {
    name: 'text-selection-menu-copy',
    screen: 'TextSelection',
    input: [
      ...drag([60, 32], [200, 32]),
      'move 120 32',
      `button ${BUTTON_RIGHT} 1`,
      `button ${BUTTON_RIGHT} 0`,
      'wait 500',
      ...keys('Return'),
      'wait 500',
      ...click(200, 272),
      ...chord('Control', 'v'),
    ],
    expectedErrors: POPUP_ERRORS,
  },
  // A link in selectable text still takes a click, but not a drag over it.
  {
    name: 'text-selection-link-click',
    screen: 'TextSelection',
    input: click(120, 92),
  },
  {
    name: 'text-selection-link-drag',
    screen: 'TextSelection',
    input: drag([120, 92], [200, 92]),
  },
  // The cursor over a link, over selectable text, and over a link in it, and
  // none over the rest, in the tree, as screenshots leave it out.
  {
    name: 'text-cursor-link',
    screen: 'TextSelection',
    input: ['move 90 138', 'wait 100'],
    accessibility: true,
    pointerCursor: true,
  },
  {
    name: 'text-cursor-off-link',
    screen: 'TextSelection',
    input: ['move 90 138', 'wait 100', 'move 34 138', 'wait 100'],
    accessibility: true,
    pointerCursor: true,
  },
  {
    name: 'text-cursor-selectable',
    screen: 'TextSelection',
    input: ['move 90 32', 'wait 100'],
    accessibility: true,
    pointerCursor: true,
  },
  {
    name: 'text-cursor-selectable-link',
    screen: 'TextSelection',
    input: ['move 120 94', 'wait 100'],
    accessibility: true,
    pointerCursor: true,
  },
  // Text selected in a text input shows as in selectable text, in GTK's own
  // theme and libadwaita's.
  {
    name: 'text-input-selected',
    screen: 'TextSelection',
    input: [...click(200, 272), ...keys('h', 'e', 'l', 'l', 'o'), ...chord('Control', 'a')],
  },
  {
    name: 'text-input-multiline-selected',
    screen: 'TextInput',
    input: [...click(200, 150), ...keys('h', 'e', 'l', 'l', 'o'), ...chord('Control', 'a')],
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {
    name: 'adwaita-text-input-selected',
    screen: 'TextSelection',
    app: 'adwaita',
    input: [...click(200, 272), ...keys('h', 'e', 'l', 'l', 'o'), ...chord('Control', 'a')],
  },
  // Tab selects all of selectable text, then reaches its link, which Return
  // activates; then the text that can't be selected, and each of its links.
  {
    name: 'text-selection-tab',
    screen: 'TextSelection',
    input: keys('Tab'),
  },
  {
    name: 'text-selection-tab-link',
    screen: 'TextSelection',
    input: keys('Tab', 'Tab', 'Tab', 'Return'),
    accessibility: true,
  },
  {
    name: 'text-links-tab',
    screen: 'TextSelection',
    input: keys('Tab', 'Tab', 'Tab', 'Tab', 'Return'),
    accessibility: true,
  },
  // Shift+Tab reaches the last link first.
  {
    name: 'text-links-tab-backward',
    screen: 'TextSelection',
    input: [...click(200, 272), ...chord('Shift', 'Tab'), ...keys('Return')],
  },
  {
    name: 'text-input',
    screen: 'TextInput',
    expectedErrors: TEXT_VIEW_ERRORS,
    accessibility: true,
  },
  {
    name: 'text-input-typing',
    screen: 'TextInput',
    type: 'Hello GTK',
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {
    name: 'text-input-submit',
    screen: 'TextInput',
    type: 'Hello GTK\n',
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {
    name: 'text-input-large-text',
    screen: 'TextInput',
    textScale: 1.25,
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {
    name: 'text-input-clear',
    screen: 'TextInput',
    type: 'Hello GTK',
    click: '372,44',
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {name: 'touch', screen: 'Touch', click: '124,48;124,48;124,120'},
  // Real clicks: the first button twice, through the overlay to the second,
  // and the first nested Text.
  {
    name: 'input-click',
    screen: 'Touch',
    input: [...click(124, 48), ...click(124, 48), ...click(124, 120), ...click(50, 182)],
  },
  // Pressing, dragging off and releasing there is no press.
  {
    name: 'input-press-drag-off',
    screen: 'Touch',
    input: drag([124, 48], [600, 400]),
  },
  // A press and release that moved in between, as pointer events report it.
  {
    name: 'input-pointer-drag',
    screen: 'PointerEvents',
    input: drag([80, 80], [100, 90], 2),
  },
  // A drag moves a box through the responder system.
  {name: 'input-drag', screen: 'Drag', input: drag([60, 60], [360, 260])},
  // In Alert.prompt's dialog, typing replaces the default, and Return is OK.
  {
    name: 'input-prompt-return',
    screen: 'Alerts',
    // The dialog takes the keyboard once the compositor shows it.
    input: [...click(104, 100), 'wait 2000', ...keys('o', 'k', 'Return')],
  },
  // Escape is Cancel, which leaves what was chosen.
  {
    name: 'input-prompt-escape',
    screen: 'Alerts',
    input: [...click(104, 100), 'wait 2000', ...keys('o', 'k', 'Escape')],
  },
  // An alert takes the keyboard from the window, and gives it back: the input
  // keeps its text, as it neither loses the focus nor takes it again.
  {
    name: 'input-window-focus-text-input',
    screen: 'WindowFocus',
    input: [
      ...click(144, 44),
      ...keys('h', 'i'),
      ...click(104, 100),
      'wait 2000',
      ...keys('Return'),
      'wait 500',
    ],
  },
  // The same for a focusable view, which Return pressed.
  {
    name: 'input-window-focus-view',
    screen: 'WindowFocus',
    input: [...keys('Tab', 'Tab', 'Return'), 'wait 2000', ...keys('Return'), 'wait 500'],
  },
  // Tab to the focusable views in order, then Return presses the button.
  {
    name: 'input-keyboard-focus',
    screen: 'Focus',
    input: keys('Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Return'),
  },
  // The content sizes of an input that grows with its text: its placeholder's
  // line as it mounts, then each new line's, until its maximum height, whose
  // scrolling text grows its content no more, as a layout must change for
  // React Native to hear of one. A single-line input's as it mounts.
  {
    name: 'input-text-input-content-size',
    screen: 'TextInputContentSize',
    input: [
      ...click(174, 44),
      ...keys('a', 'Return', 'b', 'Return', 'c', 'Return', 'd', 'Return', 'e', 'Return', 'f'),
    ],
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  // Typing, a correction, and Return, which submits.
  {
    name: 'input-typing',
    screen: 'TextInput',
    input: keys('h', 'e', 'l', 'p', 'Backspace', 'l', 'o', 'Return'),
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  // Dragging over text selects it, and typing replaces it.
  {
    name: 'input-text-selection',
    screen: 'TextInput',
    input: [...keys('h', 'e', 'l', 'l', 'o'), ...drag([40, 44], [300, 44]), ...keys('o', 'k')],
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  // A nested Text gets its own presses, and the paragraph its text's.
  {name: 'touch-text', screen: 'Touch', click: '40,182;40,210;40,238'},
  {name: 'hover', screen: 'Hover', hover: '72,72;184,72;296,72'},
  {name: 'hover-leave', screen: 'Hover', hover: '296,72;600,400'},
  // Primary clicks on the inner view, then on the outer one only.
  {name: 'pointer-events', screen: 'PointerEvents', click: '96,84;220,128'},
  // A secondary click on the inner view: no click event.
  {
    name: 'pointer-events-secondary',
    screen: 'PointerEvents',
    click: '96,84,100,3',
  },
  // Tab through the focusable views, by their position on the screen rather
  // than their written order: the child, below the row's middle, after it.
  {name: 'focus', screen: 'Focus', focus: 'next;next;next;next'},
  // Shift+Tab from nothing focused: the button, then the child, then the
  // last of the row.
  {
    name: 'focus-previous',
    screen: 'Focus',
    focus: 'previous;previous;previous',
  },
  // The button, focused, pressed as Return and Space press it: it becomes a
  // link, and keeps the focus, with no blur.
  {
    name: 'focus-activate',
    screen: 'Focus',
    focus: 'previous;activate;activate',
  },
  // The focus of assistive technologies, given to the view that is not
  // focusable, which keeps it until Tab moves on, and is no Tab stop after.
  {
    name: 'focus-accessibility',
    screen: 'Focus',
    click: '348,144',
    focus: 'next;previous',
  },
  // What React Native shows while developing: LogBox's notifications of a
  // warning and an error, its inspector, over the app, for an uncaught
  // error, and the loading banner.
  {name: 'dev-warning', screen: 'DevSupport', click: '124,48', dev: true},
  {
    name: 'dev-error',
    screen: 'DevSupport',
    click: '124,112',
    dev: true,
    expectedErrors: ['An error from the test'],
  },
  {
    name: 'dev-uncaught',
    screen: 'DevSupport',
    click: '124,176',
    dev: true,
    expectedErrors: [
      'Thrown from the test',
      // React Native's leak checker checks the surface stopped before the one
      // that stops, which exit stops together, the app's and LogBox's, before
      // React has unmounted the first.
      '[LeakChecker] Surface with id: 1 has leaked',
    ],
  },
  {name: 'dev-banner', screen: 'DevSupport', click: '124,240', dev: true},
  // Pressed once, then reloaded: the app starts again, with no presses.
  {
    name: 'dev-reload',
    screen: 'Reload',
    click: '124,48;124,112',
    dev: true,
    screenshotDelay: 4000,
  },
  // Reloaded by Metro, as when r is pressed in its terminal: the app starts
  // again.
  {
    name: 'dev-metro-reload',
    screen: 'Reload',
    dev: true,
    metroReload: true,
    screenshotDelay: 4000,
    expectedErrors: [
      // Reloaded as soon as it runs, the replaced instance is still running
      // the task that starts it, which no reload waits for. Its network
      // requests fail once the reload has taken the instance from React
      // Native's debugger, as on iOS.
      'React Native Runtime is shutting down',
    ],
  },
  // Reloaded by Metro while its JavaScript never returns: the app starts
  // again, and quits.
  {
    name: 'dev-metro-reload-hung',
    screen: 'Reload',
    click: '124,176',
    dev: true,
    metroReload: 'Reload screen: hanging',
    screenshotDelay: 4000,
  },
  {name: 'scroll-view', screen: 'ScrollView'},
  // The wheel scrolls the list, and onScroll says so.
  {name: 'input-wheel', screen: 'ScrollView', input: wheel(200, 300, 3)},
  // The wheel scrolls the first list from its offset, but not the second, with
  // scrollEnabled false; scrollTo and contentOffset still place that.
  {
    name: 'input-wheel-disabled',
    screen: 'ScrollViewOptions',
    input: [...wheel(114, 140, 2), ...wheel(318, 140, 2)],
  },
  {name: 'scroll-view-options', screen: 'ScrollViewOptions'},
  // A chat's two lists, once the normal one has reached its end, which it does
  // a batch at a time, from its start. Each list is told when it nears its
  // older end. The inverted list shows the newest at once.
  {name: 'chat-open', screen: 'ChatLists', screenshotDelay: CHAT_SETTLED_MS},
  // The wheel up, over each list, shows older messages.
  {
    name: 'chat-wheel-up',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(200, 300, -4),
      ...wheel(600, 300, -4),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Up, then back down, to the newest again.
  {
    name: 'chat-wheel-up-down',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(200, 300, -6),
      ...wheel(200, 300, 6),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // The inverted list's scrollbar, on its right, goes the way it looks: dragged
  // up, it shows older messages, which the log says, however far it got over
  // heights the list estimates. The button then takes it back to the same
  // picture, which says nothing below the scrollbar was pressed.
  {
    name: 'chat-scrollbar-drag',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      'move 381 500',
      'wait 300',
      ...drag([381, 545], [381, 300]),
      'wait 500',
      ...click(210, 38),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
    expectedLog: ['Back to the newest from older messages'],
  },
  // Page Up with the focus in the inverted list shows older messages too.
  {
    name: 'chat-keys',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...keys('Tab', 'Tab', 'Tab'),
      'wait 300',
      ...keys('Page_Up'),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // A press on a message of each list, after scrolling it.
  {
    name: 'chat-press',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(200, 300, -2),
      'wait 300',
      ...click(200, 420),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  {
    name: 'chat-press-normal',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(600, 300, -2),
      'wait 300',
      ...click(600, 420),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // scrollToOffset(0) goes back to the newest, not the oldest.
  {
    name: 'chat-to-newest',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(200, 300, -6),
      'wait 300',
      ...click(210, 38),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // A new message at the bottom of each list.
  {
    name: 'chat-new-message',
    screen: 'ChatLists',
    input: [`wait ${CHAT_SETTLED_MS}`, ...click(80, 38), `wait ${SCROLLBAR_FADED_MS}`],
  },
  // Three new messages, reading older ones in the inverted list: what shows
  // stays where it is.
  {
    name: 'chat-new-message-reading-older',
    screen: 'ChatLists',
    input: [
      `wait ${CHAT_SETTLED_MS}`,
      ...wheel(200, 300, -6),
      'wait 300',
      ...click(80, 38),
      'wait 300',
      ...click(80, 38),
      'wait 300',
      ...click(80, 38),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Older messages load as the wheel goes far up the inverted list.
  {
    name: 'chat-load-older',
    screen: 'ChatLists',
    input: [`wait ${CHAT_SETTLED_MS}`, ...wheel(200, 300, -400), `wait ${SCROLLBAR_FADED_MS}`],
  },
  // Its lists that open scrolled show their scrollbars at first, so each of
  // these waits for them to fade, which would otherwise race the screenshot.
  {
    name: 'scroll-lists',
    screen: 'ScrollViewLists',
    screenshotDelay: SCROLLBAR_FADED_MS,
  },
  // The wheel over a list that can't scroll that way, doesn't scroll, or has
  // nothing to scroll scrolls the list around it; and a sticky row stays.
  {
    name: 'input-wheel-nested',
    screen: 'ScrollViewLists',
    input: [
      ...wheel(112, 60, 2),
      ...wheel(304, 60, 2),
      ...wheel(496, 60, 2),
      ...wheel(112, 400, 2),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // With the desktop's animations off, an animated scroll is there at once.
  {
    name: 'input-scroll-without-animations',
    screen: 'ScrollViewLists',
    input: [...click(304, 360), ...wheel(112, 200, 4), `wait ${1000 + SCROLLBAR_FADED_MS}`],
    expectedLog: ['Animated scroll reached its end'],
  },
  // As when the desktop asks for reduced motion instead.
  {
    name: 'input-scroll-reduced-motion',
    screen: 'ScrollViewLists',
    animations: true,
    reducedMotion: true,
    input: [...click(304, 360), ...wheel(112, 200, 4), `wait ${1000 + SCROLLBAR_FADED_MS}`],
    expectedLog: ['Animated scroll reached its end'],
  },
  // The wheel stops an animated scroll, short of its end.
  {
    name: 'input-wheel-stops-animation',
    screen: 'ScrollViewLists',
    animations: true,
    input: [...click(304, 360), ...wheel(112, 200, 4), `wait ${1000 + SCROLLBAR_FADED_MS}`],
    expectedLog: ['Animated scroll stopped short'],
  },
  // Rows added above the fourth list leave it showing the same row.
  {
    name: 'scroll-lists-add-above',
    screen: 'ScrollViewLists',
    click: '304,300',
    screenshotDelay: SCROLLBAR_FADED_MS,
  },
  // Rows added to the sixth, then scrolling to its end at once, show the last.
  {
    name: 'scroll-lists-to-end',
    screen: 'ScrollViewLists',
    click: '496,300',
    screenshotDelay: SCROLLBAR_FADED_MS,
  },
  {name: 'scroll-view-scroll-to', screen: 'ScrollView', click: '124,44'},
  // Animations with the native driver: as the screen starts, after a press,
  // and as a list scrolls.
  {name: 'animations', screen: 'Animations', screenshotDelay: 2000},
  {
    name: 'animations-press',
    screen: 'Animations',
    click: '80,304',
    screenshotDelay: 2000,
  },
  {
    name: 'animations-scroll',
    screen: 'Animations',
    click: '500,44',
    screenshotDelay: 2000,
  },
  // The tests' native package, which the app links.
  // With the application's signals, and its shutdown, once React Native has
  // stopped, with GTK still running.
  {
    name: 'linked-package',
    screen: 'LinkedPackage',
    expectedLog: ['TestPackage: shutdown, with GTK at work'],
  },
  // The package's component, clicked twice.
  {
    name: 'linked-package-component',
    screen: 'LinkedPackage',
    click: '104,44;104,44',
  },
  // The file system package: the app's directories, and directories made in
  // them.
  {name: 'file-system', screen: 'FileSystem'},
  // An Adwaita app: GTK's widgets in libadwaita's style, and the color
  // scheme set through its style manager.
  {name: 'adwaita-controls', screen: 'Controls', app: 'adwaita'},
  // Selected text as libadwaita's stylesheet shows it, in its accent color,
  // and gray once the focus leaves.
  {
    name: 'adwaita-text-selection',
    screen: 'TextSelection',
    app: 'adwaita',
    input: drag([60, 32], [200, 50]),
  },
  {
    name: 'adwaita-text-selection-unfocused',
    screen: 'TextSelection',
    app: 'adwaita',
    input: [...drag([60, 32], [200, 50]), ...click(200, 272)],
  },
  // GTK sizing twelve views inside one another while the window resizes and
  // JavaScript commits as fast as it can.
  {
    name: 'adwaita-layout-churn',
    screen: 'LayoutChurn',
    windowed: true,
    resize:
      '700,500;640,420;760,520;600,400;720,480;660,440;780,540;620,410;740,500;680,450;800,600',
    app: 'adwaita',
  },
  {
    name: 'adwaita-text-input',
    screen: 'TextInput',
    type: 'Hello GTK',
    app: 'adwaita',
    expectedErrors: TEXT_VIEW_ERRORS,
  },
  {
    name: 'adwaita-appearance-chosen',
    screen: 'Appearance',
    click: '182,44',
    app: 'adwaita',
  },
  {name: 'adwaita-alert', screen: 'Alerts', click: '104,44', app: 'adwaita'},
  // libadwaita's typography, in the theme's colors and the desktop's fonts, as
  // its labels have them, in each color scheme and with Large Text, which
  // scales the line heights too.
  {name: 'adwaita-typography', screen: 'Typography', app: 'adwaita'},
  {name: 'adwaita-typography-dark', screen: 'Typography', app: 'adwaita', colorScheme: 'dark'},
  {name: 'adwaita-typography-large-text', screen: 'Typography', app: 'adwaita', textScale: 1.25},
  // A toolbar view: a header bar, the content at the size GTK gives it, and
  // a bottom bar, hidden from assistive technologies, which stays hidden
  // once the press makes the toolbar view a landmark.
  {
    name: 'adwaita-toolbar',
    screen: 'Toolbar',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-toolbar-press',
    screen: 'Toolbar',
    click: '104,91',
    app: 'adwaita',
    accessibility: true,
  },
  // With the desktop's Large Text, which the header bar's height follows.
  {
    name: 'adwaita-toolbar-large-text',
    screen: 'Toolbar',
    textScale: 1.25,
    app: 'adwaita',
  },
  // The switch adds a second top bar, which makes libadwaita's header bar
  // shorter, then removes it, which makes it as tall again.
  {name: 'adwaita-toolbar-bars', screen: 'ToolbarBars', app: 'adwaita'},
  {
    name: 'adwaita-toolbar-bars-second',
    screen: 'ToolbarBars',
    click: '632,23',
    app: 'adwaita',
  },
  {
    name: 'adwaita-toolbar-bars-removed',
    screen: 'ToolbarBars',
    click: '632,23;632,20',
    app: 'adwaita',
  },
  // The content's button, with the keyboard focus, adds the second bar, which
  // moves the content and leaves it the focus: Enter again removes it.
  {
    name: 'adwaita-toolbar-bars-focus',
    screen: 'ToolbarBars',
    focus: 'next;next;activate;activate',
    app: 'adwaita',
  },
  // A navigation view: its first page, then the second, which the first's
  // button pushes, hiding the first from assistive technologies.
  {
    name: 'adwaita-navigation',
    screen: 'Navigation',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-navigation-push',
    screen: 'Navigation',
    click: '104,90',
    app: 'adwaita',
    accessibility: true,
  },
  // Pushed twice, then popped from JavaScript, back to the second page.
  {
    name: 'adwaita-navigation-pop',
    screen: 'Navigation',
    click: '104,90;104,154;104,90',
    app: 'adwaita',
  },
  // The user pops the second page with its back button, or the third with
  // Escape, once the focus is in it, and the page reports it.
  {
    name: 'adwaita-navigation-back',
    screen: 'Navigation',
    click: '104,90;23,23',
    app: 'adwaita',
  },
  {
    name: 'adwaita-navigation-escape',
    screen: 'Navigation',
    click: '104,90;104,154',
    focus: 'next;escape',
    app: 'adwaita',
  },
  // From the keyboard: Return pushes the second page, whose first button
  // takes the focus, then the third, from the second's second button, and
  // pops the third from JavaScript, which gives that button the focus back.
  {
    name: 'adwaita-navigation-focus',
    screen: 'Navigation',
    focus: 'next;activate;next;activate;activate',
    app: 'adwaita',
  },
  // A stack navigator on a navigation view: its first screen, then a note,
  // which the first screen's button opens.
  {
    name: 'adwaita-stack',
    screen: 'Stack',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-stack-push',
    screen: 'Stack',
    click: '104,90',
    app: 'adwaita',
  },
  // Two notes, then the user goes back from the second with its back button,
  // which pops its route.
  {
    name: 'adwaita-stack-back',
    screen: 'Stack',
    click: '104,90;104,90;23,23',
    app: 'adwaita',
  },
  // A note goes back from JavaScript.
  {
    name: 'adwaita-stack-go-back',
    screen: 'Stack',
    click: '104,90;104,154',
    app: 'adwaita',
  },
  // A note that prevents going back, which hides its back button, and keeps
  // it from going back from JavaScript.
  {
    name: 'adwaita-stack-prevented',
    screen: 'Stack',
    click: '104,90;104,218;104,154',
    app: 'adwaita',
  },
  // File-based routing: the first page, in tabs in a stack.
  {
    name: 'router',
    screen: 'Router',
    app: 'adwaita',
  },
  // A tab, by its link.
  {
    name: 'router-tab',
    screen: 'Router',
    click: '656,90',
    app: 'adwaita',
  },
  // Back to the first tab, whose href is the root.
  {
    name: 'router-tab-back',
    screen: 'Router',
    click: '656,90;104,90',
    app: 'adwaita',
  },
  // A tab only navigating leads to, which it shows while in focus.
  {
    name: 'router-hidden-tab',
    screen: 'Router',
    click: '104,154',
    app: 'adwaita',
  },
  // Then another tab, which removes it from the tabs.
  {
    name: 'router-hidden-tab-left',
    screen: 'Router',
    click: '104,154;276,23',
    app: 'adwaita',
  },
  // A dynamic route, with a title of its own.
  {
    name: 'router-dynamic',
    screen: 'Router',
    click: '104,90',
    app: 'adwaita',
  },
  // An href's params, for the route and the query.
  {
    name: 'router-params',
    screen: 'Router',
    click: '288,90',
    app: 'adwaita',
  },
  // A catch-all, with a repeated query.
  {
    name: 'router-catch-all',
    screen: 'Router',
    click: '472,90',
    app: 'adwaita',
  },
  // A Link as text.
  {
    name: 'router-text-link',
    screen: 'Router',
    click: '39,208',
    app: 'adwaita',
  },
  // What matches nothing, in the router's own page.
  {
    name: 'router-not-found',
    screen: 'Router',
    click: '288,154',
    app: 'adwaita',
  },
  // A Redirect replaces its page, here with the tabs on the Settings tab.
  {
    name: 'router-redirect',
    screen: 'Router',
    click: '472,154',
    app: 'adwaita',
  },
  // From note 1, the next pushed, then navigated to, which adds a page for another note.
  {
    name: 'router-push-navigate',
    screen: 'Router',
    click: '104,90;104,90;288,90',
    app: 'adwaita',
  },
  // Navigating to a note the stack has unwinds to it.
  {
    name: 'router-unwind',
    screen: 'Router',
    click: '104,90;104,90;288,90;472,90',
    app: 'adwaita',
  },
  // So its back button leads to the first page.
  {
    name: 'router-unwind-back',
    screen: 'Router',
    click: '104,90;104,90;288,90;472,90;23,23',
    app: 'adwaita',
  },
  // Replacing the note, then going back past it.
  {
    name: 'router-replace',
    screen: 'Router',
    click: '104,90;656,90',
    app: 'adwaita',
  },
  {
    name: 'router-replace-back',
    screen: 'Router',
    click: '104,90;656,90;288,154',
    app: 'adwaita',
  },
  // A relative href.
  {
    name: 'router-relative',
    screen: 'Router',
    click: '104,90;104,154',
    app: 'adwaita',
  },
  // A param set on the page.
  {
    name: 'router-set-param',
    screen: 'Router',
    click: '104,90;472,154',
    app: 'adwaita',
  },
  // Dismissing all a stack's pages.
  {
    name: 'router-dismiss-all',
    screen: 'Router',
    click: '104,90;104,90;656,154',
    app: 'adwaita',
  },
  // A layout's Slot around its page, then the next page, by a relative href.
  {
    name: 'router-slot',
    screen: 'Router',
    click: '656,154',
    app: 'adwaita',
  },
  {
    name: 'router-slot-other',
    screen: 'Router',
    click: '656,154;104,130',
    app: 'adwaita',
  },
  // The app the website's home page shows, light and dark, and a person
  // searching its notes.
  {name: 'home', screen: 'RouterHome', app: 'adwaita'},
  {name: 'home-dark', screen: 'RouterHome', colorScheme: 'dark', app: 'adwaita'},
  {
    name: 'home-search',
    screen: 'RouterHome',
    input: [...click(500, 87), ...keys('i', 'd')],
    app: 'adwaita',
  },
  // A sidebar as the root layout, with rows only for its pages, not a message.
  {
    name: 'router-sidebar',
    screen: 'RouterSidebar',
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-message',
    screen: 'RouterSidebar',
    click: '304,90',
    app: 'adwaita',
  },
  // A sidebar of the app's own, a list of chats, as the root layout: its rows
  // Alice, Bob, Carol and Saved at y 70, 108, 146 and 184, a pick there, and,
  // collapsed, the chat it shows, the sidebar again from its back button at
  // (24, 23), and the same chat picked again, and the saved messages, a page
  // without params, picked again.
  {
    name: 'router-sidebar-content',
    screen: 'RouterSidebarContent',
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-pick',
    screen: 'RouterSidebarContent',
    input: click(100, 108),
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-collapsed',
    screen: 'RouterSidebarContentCollapsed',
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-collapsed-pick',
    screen: 'RouterSidebarContentCollapsed',
    input: click(100, 108),
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-collapsed-back',
    screen: 'RouterSidebarContentCollapsed',
    input: [...click(100, 108), 'wait 200', ...click(24, 23)],
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-collapsed-again',
    screen: 'RouterSidebarContentCollapsed',
    input: [...click(100, 108), 'wait 200', ...click(24, 23), 'wait 200', ...click(100, 108)],
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-content-collapsed-again-saved',
    screen: 'RouterSidebarContentCollapsed',
    input: [...click(100, 184), 'wait 200', ...click(24, 23), 'wait 200', ...click(100, 184)],
    app: 'adwaita',
  },
  // No root layout, so no header bar: a page, another, and its own +not-found.
  {
    name: 'router-plain',
    screen: 'RouterPlain',
    app: 'adwaita',
  },
  {
    name: 'router-plain-other',
    screen: 'RouterPlain',
    click: '104,44',
    app: 'adwaita',
  },
  {
    name: 'router-plain-not-found',
    screen: 'RouterPlain',
    click: '288,44',
    app: 'adwaita',
  },
  // Starting at a page, whose Redirect happens before the container is ready.
  {
    name: 'router-start',
    screen: 'RouterStart',
    app: 'adwaita',
  },
  // Real GtkButtons, as libadwaita styles them, light and dark; a person's clicks
  // on React Native's and the package's, and keys, which GTK handles.
  {name: 'buttons', screen: 'Buttons', app: 'adwaita', accessibility: true},
  {name: 'buttons-dark', screen: 'Buttons', app: 'adwaita', colorScheme: 'dark'},
  {
    name: 'buttons-input',
    screen: 'Buttons',
    app: 'adwaita',
    input: [...click(50, 40), 'wait 200', ...click(50, 86)],
  },
  {
    name: 'buttons-keyboard',
    screen: 'Buttons',
    app: 'adwaita',
    input: keys('Tab', 'Return'),
  },
  // Real GtkMenuButtons, as libadwaita styles them: closed; a person opening
  // the main menu; choosing an item, which closes it; checking the check mark
  // and opening the menu again; opening the submenu; and F10, which opens the
  // main menu, then the keys, which choose its second item.
  {name: 'menu-button', screen: 'MenuButtons', app: 'adwaita', accessibility: true},
  {
    name: 'menu-button-open',
    screen: 'MenuButtons',
    app: 'adwaita',
    input: click(...MAIN_MENU),
    expectedErrors: POPUP_ERRORS,
  },
  {
    name: 'menu-button-choose',
    screen: 'MenuButtons',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [...click(...MAIN_MENU), 'wait 500', ...click(MENU_X, MENU_ITEM_Y[0])],
  },
  {
    name: 'menu-button-check',
    screen: 'MenuButtons',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [
      ...click(...MAIN_MENU),
      'wait 500',
      ...click(MENU_X, MENU_ITEM_Y[3]),
      'wait 500',
      ...click(...MAIN_MENU),
    ],
  },
  {
    name: 'menu-button-submenu',
    screen: 'MenuButtons',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [...click(...MAIN_MENU), 'wait 500', ...click(MENU_X, MENU_ITEM_Y[4])],
  },
  {
    name: 'menu-button-keys',
    screen: 'MenuButtons',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [...keys('F10'), 'wait 500', ...keys('Down', 'Return')],
  },
  // Context menus, as libadwaita styles them: closed; a person's right click,
  // which opens one at the pointer; choosing an item, which closes it; the
  // submenu; a click, which presses the message rather than opening its menu;
  // a finger's long press, which opens the menu without pressing, then its tap
  // on an item; and the Menu key while the focus is in the message, which
  // opens the menu below it, then the keys, which move to its third item.
  {name: 'context-menu', screen: 'ContextMenus', app: 'adwaita', accessibility: true},
  {
    name: 'context-menu-open',
    screen: 'ContextMenus',
    app: 'adwaita',
    input: [...rightClick(...RECEIVED_MESSAGE), 'wait 500'],
    expectedErrors: POPUP_ERRORS,
  },
  {
    name: 'context-menu-choose',
    screen: 'ContextMenus',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [
      ...rightClick(...RECEIVED_MESSAGE),
      'wait 500',
      ...click(RECEIVED_MENU_X, RECEIVED_MENU_ITEM_Y[0]),
    ],
  },
  {
    name: 'context-menu-submenu',
    screen: 'ContextMenus',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [
      ...rightClick(...RECEIVED_MESSAGE),
      'wait 500',
      ...click(RECEIVED_MENU_X, RECEIVED_MENU_ITEM_Y[2]),
    ],
  },
  {
    name: 'context-menu-press',
    screen: 'ContextMenus',
    app: 'adwaita',
    input: click(...SENT_MESSAGE),
  },
  {
    name: 'context-menu-long-press',
    screen: 'ContextMenus',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [
      ...longPress(...SENT_MESSAGE, 1000),
      'wait 500',
      ...tap(SENT_MENU_X, SENT_MENU_ITEM_Y[1]),
    ],
  },
  {
    name: 'context-menu-keys',
    screen: 'ContextMenus',
    app: 'adwaita',
    expectedErrors: POPUP_ERRORS,
    input: [...keys('Tab', 'Menu'), 'wait 500', ...keys('Down', 'Down')],
  },
  // Real GtkEntries, as libadwaita styles them, light and dark; a person's typing
  // and submitting, which GTK handles, with JavaScript controlling the text; and
  // JavaScript clearing it, which shows the placeholder again.
  // A person's desktop has a keyboard, which only a scenario with input has: without
  // one, GTK leaves a password entry's Caps Lock warning showing.
  {
    name: 'entries',
    screen: 'Entries',
    app: 'adwaita',
    accessibility: true,
    input: ['wait 100'],
  },
  {
    name: 'entries-dark',
    screen: 'Entries',
    app: 'adwaita',
    colorScheme: 'dark',
    input: ['wait 100'],
  },
  {
    name: 'entries-input',
    screen: 'Entries',
    app: 'adwaita',
    input: [...click(100, 40), 'wait 200', ...keys('h', 'i', 'Return')],
  },
  {
    name: 'entries-clear',
    screen: 'Entries',
    app: 'adwaita',
    input: [...click(100, 40), 'wait 200', ...keys('h', 'i'), 'wait 200', ...click(60, 180)],
  },
  // Typing in a search entry, then its clear icon, which JavaScript hears of.
  {
    name: 'entries-search',
    screen: 'Entries',
    app: 'adwaita',
    input: [...click(100, 225), 'wait 200', ...keys('h', 'i')],
  },
  {
    name: 'entries-search-clear',
    screen: 'Entries',
    app: 'adwaita',
    input: [...click(100, 225), 'wait 200', ...keys('h', 'i'), 'wait 200', ...click(306, 225)],
  },
  // A controlled password stays hidden as it rerenders, and shows when asked to,
  // and stays so as it rerenders with another key.
  {
    name: 'entries-password',
    screen: 'Entries',
    app: 'adwaita',
    input: [...click(100, 271), 'wait 200', ...keys('h', 'i')],
  },
  {
    name: 'entries-password-peek',
    screen: 'Entries',
    app: 'adwaita',
    input: [
      ...click(100, 271),
      'wait 200',
      ...keys('h', 'i'),
      'wait 200',
      ...click(306, 271),
      'wait 200',
      ...click(100, 271),
      'wait 200',
      ...keys('o'),
    ],
  },
  // Action rows, light and dark, with the pointer away from the rows.
  {
    name: 'action-row',
    screen: 'ActionRow',
    app: 'adwaita',
    accessibility: true,
    input: ['move 700 500', 'wait 100'],
  },
  {
    name: 'action-row-dark',
    screen: 'ActionRow',
    app: 'adwaita',
    colorScheme: 'dark',
    input: ['move 700 500', 'wait 100'],
  },
  // A person's click on the activatable row, which shows a suffix before its
  // arrow, and on the first row's button, which the row leaves to it.
  {
    name: 'action-row-activate',
    screen: 'ActionRow',
    app: 'adwaita',
    accessibility: true,
    input: [...click(200, 136), 'wait 200', ...click(333, 81), 'move 700 500', 'wait 100'],
  },
  // Activated again, after the double-click time (a double click activates
  // once, as GTK has it), it removes that suffix.
  {
    name: 'action-row-activate-twice',
    screen: 'ActionRow',
    app: 'adwaita',
    input: [...click(200, 136), 'wait 600', ...click(200, 136), 'move 700 500', 'wait 100'],
  },
  // The keyboard: Tab to the first row, Down to the activatable one, and
  // Space, which activates it. The inactive row ignores Return.
  {
    name: 'action-row-keyboard',
    screen: 'ActionRow',
    app: 'adwaita',
    input: [
      'move 700 500',
      ...keys('Tab'),
      'wait 100',
      ...keys('Return'),
      'wait 100',
      ...keys('Down', 'Space'),
      'wait 100',
    ],
  },
  // Boxed lists of entry rows, light and dark, with the
  // pointer away from the rows, which it would highlight.
  {
    name: 'boxed-list',
    screen: 'BoxedList',
    app: 'adwaita',
    accessibility: true,
    input: ['move 700 500', 'wait 100'],
  },
  {
    name: 'boxed-list-dark',
    screen: 'BoxedList',
    app: 'adwaita',
    colorScheme: 'dark',
    input: ['move 700 500', 'wait 100'],
  },
  // A person's typing in an entry row, with JavaScript controlling the text,
  // and Return, which submits and leaves the row, as a TextInput does.
  {
    name: 'boxed-list-input',
    screen: 'BoxedList',
    app: 'adwaita',
    input: [...click(100, 81), 'wait 200', ...keys('5', '5', '5', '1', '2', '3', 'Return')],
  },
  // A row shown above the focused one, which keeps the keyboard: the password's
  // fifth character goes in it.
  {
    name: 'boxed-list-insert',
    screen: 'BoxedList',
    app: 'adwaita',
    accessibility: true,
    input: [...click(100, 136), 'wait 200', ...keys('a', 'b', 'c', 'd'), 'wait 200', ...keys('e')],
  },
  // The password row's peek button shows the password.
  {
    name: 'boxed-list-peek',
    screen: 'BoxedList',
    app: 'adwaita',
    input: [...click(100, 136), 'wait 200', ...keys('a', 'b'), 'wait 200', ...click(353, 136)],
  },
  // A FlatList of chats as a navigation sidebar's rows, beside a rich list.
  // Each scenario waits for FlatList to render every chat before its input,
  // so the content's height and the rows are the same each run, and ends
  // with the pointer away from the rows, which it would highlight, once the
  // scrollbar has faded.
  {
    name: 'list-box',
    screen: 'ListBox',
    app: 'adwaita',
    accessibility: true,
    input: [`wait ${LIST_BOX_SETTLED_MS}`, 'move 700 500', `wait ${SCROLLBAR_FADED_MS}`],
  },
  // A click selects and activates Bob 1.
  {
    name: 'list-box-click',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(150, 98),
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // While the app ignores selections, a click leaves none selected.
  {
    name: 'list-box-ignored',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(402, 87),
      ...click(150, 98),
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Ctrl and a click on the selected row leave none selected.
  {
    name: 'list-box-unselect',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(150, 98),
      'wait 200',
      `key ${KEY_CODES.Control} 1`,
      ...click(150, 98),
      `key ${KEY_CODES.Control} 0`,
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // From Alice 0, the arrow keys select Dave 3, which Enter activates.
  {
    name: 'list-box-keys',
    screen: 'ListBox',
    app: 'adwaita',
    accessibility: true,
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(150, 50),
      'move 700 500',
      'wait 200',
      ...keys('Down', 'Down', 'Down', 'Return'),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Forty presses of Down select Alice 40, which the list scrolls to and
  // FlatList renders.
  {
    name: 'list-box-keys-far',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(150, 50),
      'move 700 500',
      'wait 200',
      ...Array.from({length: 40}, () => [...keys('Down'), 'wait 30']).flat(),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Page Down twice, then Page Up, a page of rows at a time.
  {
    name: 'list-box-page',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(150, 50),
      'move 700 500',
      'wait 200',
      ...keys('Page_Down'),
      'wait 200',
      ...keys('Page_Down'),
      'wait 200',
      ...keys('Page_Up'),
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // scrollToIndex puts the 30th chat at the top.
  {
    name: 'list-box-scroll-to',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(382, 41),
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // The wheel scrolls halfway down the list.
  {
    name: 'list-box-wheel',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...wheel(150, 300, 60),
      'wait 800',
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Clicks on the rich list's three rows activate the first and the third.
  {
    name: 'list-box-rich',
    screen: 'ListBox',
    app: 'adwaita',
    input: [
      `wait ${LIST_BOX_SETTLED_MS}`,
      ...click(550, 199),
      ...click(550, 247),
      ...click(550, 295),
      'move 700 500',
      `wait ${SCROLLBAR_FADED_MS}`,
    ],
  },
  // Views GTK places, in a header bar and a status page, and an entry row a
  // boxed list holds, are where GTK drew them to React Native, as
  // measureInWindow says.
  {
    name: 'placed-views',
    screen: 'PlacedViews',
    app: 'adwaita',
    screenshotDelay: 1500,
  },
  // A narrower window: the header bar centers its title again, which moves it
  // without resizing it, and the status page its button.
  {
    name: 'placed-views-resized',
    screen: 'PlacedViews',
    app: 'adwaita',
    windowed: true,
    resize: '500,400',
    screenshotDelay: 1500,
  },
  // Avatars: initials at several sizes, in the colors their names pick, icons,
  // a photo, and one that fails to load, light and dark; a person's click that
  // removes the photo, after which its initials show.
  {
    name: 'avatar',
    screen: 'Avatar',
    app: 'adwaita',
    accessibility: true,
    input: ['wait 500'],
  },
  {
    name: 'avatar-dark',
    screen: 'Avatar',
    app: 'adwaita',
    colorScheme: 'dark',
    input: ['wait 500'],
  },
  {
    name: 'avatar-remove-photo',
    screen: 'Avatar',
    app: 'adwaita',
    input: ['wait 500', ...click(92, 217)],
  },
  // libadwaita's spinners, at their own size and at others, light and dark.
  // They turn whatever the desktop's settings, so what is inside their
  // outlines is left out: the outlines show their sizes.
  {
    name: 'spinner',
    screen: 'Spinner',
    app: 'adwaita',
    accessibility: true,
    moving: SPINNERS,
  },
  {name: 'spinner-dark', screen: 'Spinner', app: 'adwaita', colorScheme: 'dark', moving: SPINNERS},
  // A status page, light and dark, and a person's click on the button it holds.
  {
    name: 'status-page',
    screen: 'StatusPage',
    app: 'adwaita',
    accessibility: true,
    input: ['move 700 550', 'wait 100'],
  },
  {
    name: 'status-page-dark',
    screen: 'StatusPage',
    app: 'adwaita',
    colorScheme: 'dark',
    input: ['move 700 550', 'wait 100'],
  },
  {
    name: 'status-page-press',
    screen: 'StatusPage',
    app: 'adwaita',
    input: [...click(400, 424), 'wait 200', ...click(400, 424)],
  },
  // Theme colors, in libadwaita, light and dark; a change of color scheme while
  // running, which must look as starting in it does, and back.
  {name: 'platform-colors', screen: 'PlatformColors', app: 'adwaita'},
  {
    name: 'platform-colors-dark',
    screen: 'PlatformColors',
    app: 'adwaita',
    colorScheme: 'dark',
  },
  {
    name: 'platform-colors-live',
    screen: 'PlatformColors',
    app: 'adwaita',
    input: click(104, 364),
  },
  {
    name: 'platform-colors-live-back',
    screen: 'PlatformColors',
    app: 'adwaita',
    input: [...click(104, 364), 'wait 500', ...click(104, 364)],
  },
  // Icons: at each size, in colors, and in tabs by the icon theme's names; in a
  // dark theme, which they follow without a color; and a person's click, which
  // moves the star to its filled state.
  {name: 'icons', screen: 'Icons', app: 'adwaita', accessibility: true},
  {name: 'icons-dark', screen: 'Icons', app: 'adwaita', colorScheme: 'dark'},
  {
    name: 'icons-state',
    screen: 'Icons',
    app: 'adwaita',
    input: click(104, 346),
    screenshotDelay: 1500,
  },
  // A tab with an icon added once the theme has been read.
  {
    name: 'icons-late-tab',
    screen: 'Icons',
    app: 'adwaita',
    input: click(344, 346),
  },
  // How the router navigates, case by case, which takes a while: the screen
  // says how many passed, and each that failed.
  {
    name: 'router-conformance',
    screen: 'RouterConformance',
    app: 'adwaita',
    screenshotDelay: 45000,
  },
  // A person's click on a Link, through Wayland.
  {
    name: 'router-input',
    screen: 'Router',
    input: click(104, 90),
    app: 'adwaita',
  },
  // A person's clicks in each navigator, whose widgets a press goes through
  // on its way to the surface: a view in a navigation view, then its back
  // button; a tab; a sidebar's row, then a view beside it.
  {
    name: 'adwaita-stack-input',
    screen: 'Stack',
    input: click(104, 90),
    app: 'adwaita',
  },
  {
    name: 'adwaita-stack-input-back',
    screen: 'Stack',
    input: [...click(104, 90), 'wait 1000', ...click(23, 23)],
    app: 'adwaita',
  },
  {
    name: 'router-tabs-input',
    screen: 'RouterTabs',
    input: click(462, 23),
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-input',
    screen: 'RouterSidebar',
    input: click(100, 116),
    app: 'adwaita',
  },
  {
    name: 'router-sidebar-input-view',
    screen: 'RouterSidebar',
    input: click(304, 90),
    app: 'adwaita',
  },
  // Tabs as the root layout: its pages, not the router's +not-found, which shows once navigated to.
  {
    name: 'router-tabs',
    screen: 'RouterTabs',
    app: 'adwaita',
  },
  {
    name: 'router-tabs-not-found',
    screen: 'RouterTabs',
    click: '104,90',
    app: 'adwaita',
  },
  // A view stack, with a view switcher in its header bar.
  {
    name: 'adwaita-view-stack',
    screen: 'ViewStack',
    app: 'adwaita',
    accessibility: true,
  },
  // The user switches to Sent from the switcher, and the view stack shows
  // it, as it follows the switches, or shows the inbox again, as it does
  // not.
  {
    name: 'adwaita-view-stack-switch',
    screen: 'ViewStack',
    click: '399,23',
    app: 'adwaita',
  },
  {
    name: 'adwaita-view-stack-ignored',
    screen: 'ViewStack',
    click: '104,90;399,23',
    app: 'adwaita',
  },
  // The view switcher bar at the bottom, from which the user switches to
  // Archive.
  {
    name: 'adwaita-view-stack-bar',
    screen: 'ViewStack',
    click: '104,154;503,577',
    app: 'adwaita',
    accessibility: true,
  },
  // A tab navigator, with its tabs in the header bar, from which the user
  // switches to Sent, or not to the archive, which the inbox locks.
  {
    name: 'adwaita-tabs',
    screen: 'Tabs',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-tabs-switch',
    screen: 'Tabs',
    click: '399,23',
    app: 'adwaita',
  },
  {
    name: 'adwaita-tabs-prevented',
    screen: 'Tabs',
    click: '104,90;522,23',
    app: 'adwaita',
  },
  // Too narrow for the tabs in the header bar, which are below the screens.
  {
    name: 'adwaita-tabs-narrow',
    screen: 'Tabs',
    textScale: 1.5,
    app: 'adwaita',
  },
  // A sidebar navigator, its sidebar beside the screen it shows, with Inbox
  // at (100, 73), Sent at (100, 117) and Archive at (100, 203), and the
  // inbox's button at (304, 90).
  {
    name: 'adwaita-sidebar',
    screen: 'Sidebar',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-sidebar-pick',
    screen: 'Sidebar',
    click: '100,117',
    app: 'adwaita',
  },
  {
    name: 'adwaita-sidebar-prevented',
    screen: 'Sidebar',
    click: '304,90;100,203',
    app: 'adwaita',
  },
  // A view switcher sidebar with what it shows above and below its rows, and
  // a person's click on the button below them, which adds a row between them.
  // The sidebar's rows end at x 254, inside its margins, as do the slots,
  // whose button, New Folder, is at (129, 188).
  {name: 'adwaita-sidebar-slots', screen: 'SidebarSlots', app: 'adwaita', accessibility: true},
  {
    name: 'adwaita-sidebar-slots-add',
    screen: 'SidebarSlots',
    app: 'adwaita',
    input: [...click(129, 188), 'wait 300', ...click(129, 232), 'wait 300', ...click(100, 182)],
  },
  // A split view's sidebar at the width its props give it: 0.4 of the
  // screen's, 320, then, on a narrower window, its minimum, 300.
  {name: 'adwaita-sidebar-width', screen: 'SidebarWidth', app: 'adwaita'},
  {
    name: 'adwaita-sidebar-width-minimum',
    screen: 'SidebarWidth',
    windowed: true,
    resize: '600,500',
    app: 'adwaita',
  },
  // Collapsed on a narrow window: the sidebar, as a page, with Inbox at
  // (180, 97) and Sent at (180, 152), then the screen picked there, even the
  // one focused already, with a back button at (24, 23).
  // A desktop that prefers dark.
  {
    name: 'adwaita-sidebar-dark',
    screen: 'Sidebar',
    colorScheme: 'dark',
    app: 'adwaita',
  },
  {
    name: 'adwaita-sidebar-collapsed',
    screen: 'Sidebar',
    windowed: true,
    resize: '360,500',
    app: 'adwaita',
  },
  {
    name: 'adwaita-sidebar-collapsed-pick',
    screen: 'Sidebar',
    windowed: true,
    resize: '360,500',
    click: '180,152',
    app: 'adwaita',
  },
  {
    name: 'adwaita-sidebar-collapsed-focused',
    screen: 'Sidebar',
    windowed: true,
    resize: '360,500',
    click: '180,97',
    app: 'adwaita',
  },
  {
    name: 'adwaita-sidebar-collapsed-back',
    screen: 'Sidebar',
    windowed: true,
    resize: '360,500',
    click: '180,152;24,23',
    app: 'adwaita',
  },
  // A header bar with what it shows at its start and end, centered in it.
  {
    name: 'adwaita-header-bar',
    screen: 'HeaderBar',
    app: 'adwaita',
    accessibility: true,
  },
  {
    name: 'adwaita-header-bar-press',
    screen: 'HeaderBar',
    click: '54,23;632,23',
    app: 'adwaita',
  },
  // A title widget of React content, as large as it is, centered.
  {name: 'adwaita-header-bar-title', screen: 'HeaderBarTitle', app: 'adwaita', accessibility: true},
  // The switch makes the start's button taller, and the header bar with it,
  // then short again.
  {
    name: 'adwaita-header-bar-tall',
    screen: 'HeaderBar',
    click: '555,23',
    app: 'adwaita',
  },
  {
    name: 'adwaita-header-bar-short',
    screen: 'HeaderBar',
    click: '555,23;555,38',
    app: 'adwaita',
  },
  // A switch alone in a header bar, which GTK measures where it is, with
  // libadwaita's margins there, and one in the content, without them.
  {
    name: 'adwaita-header-bar-switch',
    screen: 'HeaderBarSwitch',
    app: 'adwaita',
  },
  // Tab moves through the start, then the end: the switch, then the button,
  // which Enter presses.
  {
    name: 'adwaita-header-bar-focus',
    screen: 'HeaderBar',
    focus: 'next;next;next;activate',
    app: 'adwaita',
  },
  // Each child of a header bar's start and end in a slot of its own, which
  // libadwaita spaces. Enter on the toggle shows a box before it, which moves
  // it, keeping the keyboard focus, and one before the end's box; Enter again
  // hides them.
  {name: 'adwaita-header-bar-slots', screen: 'HeaderBarSlots', app: 'adwaita'},
  {
    name: 'adwaita-header-bar-slots-add',
    screen: 'HeaderBarSlots',
    focus: 'next;activate',
    app: 'adwaita',
  },
  {
    name: 'adwaita-header-bar-slots-remove',
    screen: 'HeaderBarSlots',
    focus: 'next;activate;activate',
    app: 'adwaita',
  },
];
