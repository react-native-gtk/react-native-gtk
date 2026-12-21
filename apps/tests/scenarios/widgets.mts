// libadwaita's widgets, and GTK's that it styles: menus, drop-downs, rows,
// lists, avatars, status pages, toolbars and header bars, with a person's
// mouse, finger and keyboard. Coordinates are documented in each
// screen.

import {
  FOCUS_MOVED,
  click,
  keys,
  longPress,
  move,
  resize,
  rightClick,
  tap,
  text,
  wait,
} from '../harness/input.mts';
import {WEBSITE_WINDOW, screen} from '../harness/scenario.mts';
import {POPUP_ERRORS} from './errors.mts';

// The menu button screen's main menu button, and where its menu shows its
// items, once open: a point inside them, and the middle of each, top to
// bottom.
const MAIN_MENU: [number, number] = [759, 41];
const MENU_X = 700;
const MENU_ITEM_Y = [91, 123, 155, 200, 232, 277, 309];
// Opens the main menu, in a popup, which takes the keyboard.
const OPEN_MENU = [...click(...MAIN_MENU), FOCUS_MOVED];

// The combo row screen's Theme, open: a point inside its items, and the
// middle of each, Follow System, Light and Dark.
const THEME_X = 350;
const THEME_ITEM_Y = [125, 161, 197];
const OPEN_THEME = [...click(200, 81), FOCUS_MOVED];

// The drop-down screen's Sort By, View and Quality, and its Change Sorts
// button; once Sort By or View is open, a point inside its items, and the
// middle of each, top to bottom.
const SORT: [number, number] = [50, 41];
const VIEW: [number, number] = [50, 87];
const QUALITY: [number, number] = [50, 133];
const CHANGE_SORTS: [number, number] = [90, 208];
const DROP_DOWN_ITEM_X = 80;
const SORT_ITEM_Y = [88, 124, 160];
const VIEW_ITEM_Y = [134, 170];
// Opens Sort By, in a popup, which takes the keyboard.
const OPEN_SORT = [...click(...SORT), FOCUS_MOVED];

// The context menu screen's messages, a point inside each, and where each
// one's menu shows its items, once open there: a point inside them, and the
// middle of each, top to bottom.
const RECEIVED_MESSAGE: [number, number] = [120, 56];
const RECEIVED_MENU_X = 160;
const RECEIVED_MENU_ITEM_Y = [78, 110, 155, 200];
const SENT_MESSAGE: [number, number] = [560, 144];
const SENT_MENU_X = 600;
const SENT_MENU_ITEM_Y = [166, 198, 230, 275];
// Opens the received message's menu at the pointer.
const OPEN_CONTEXT_MENU = [...rightClick(...RECEIVED_MESSAGE), FOCUS_MOVED];

// The popover screen's Zoom button, color swatch and Details button, and,
// once each popover is open, its buttons: the zoom's Zoom In and Reset, the
// colors' Green, and the details' Done.
const ZOOM: [number, number] = [63, 44];
const ZOOM_IN: [number, number] = [118, 98];
const ZOOM_RESET: [number, number] = [179, 98];
const SWATCH: [number, number] = [400, 44];
const GREEN: [number, number] = [400, 128];
const DETAILS: [number, number] = [733, 44];
const DONE: [number, number] = [700, 129];
// Opens the zoom popover, which takes the keyboard.
const OPEN_ZOOM = [...click(...ZOOM), FOCUS_MOVED];

// The pointer away from rows, which it would highlight.
const AWAY = move(700, 500);

// The middle of the Undo button of the toast overlay screen's Note deleted
// toast, at the bottom of the window.
const UNDO: [number, number] = [530, 552];

// The Banner screen's Reconnect, on its first banner, and Go Offline, once
// Reconnect has hidden it.
const RECONNECT: [number, number] = [738, 66];
const GO_OFFLINE: [number, number] = [104, 87];

// Closes the reference's dialog: a click on its title, then Escape, and a
// wait while it hides, as the window won't close while it's open.
const CLOSE_REFERENCE_DIALOG = [...click(400, 253), ...keys('Escape'), wait(500)];

export const WIDGETS_SCENARIOS = [
  // Real GtkMenuButtons, as libadwaita styles them: closed; a person opening
  // the main menu, then
  // choosing an item, which closes it; checking the check mark and opening
  // the menu again; opening the submenu; F10, which opens the main menu, then
  // the keys, which choose its second item; and F10 in a window, 800 by 600,
  // whose shadow its screenshot leaves out, with the menu below its button.
  ...screen(
    'MenuButtons',
    {expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      open: [
        ...OPEN_MENU,
        'screenshot',
        ...click(MENU_X, MENU_ITEM_Y[0]),
        FOCUS_MOVED,
        'screenshot menu-buttons-choose',
      ],
      check: [...OPEN_MENU, ...click(MENU_X, MENU_ITEM_Y[3]), FOCUS_MOVED, ...OPEN_MENU],
      submenu: [...OPEN_MENU, ...click(MENU_X, MENU_ITEM_Y[4])],
      keys: [...keys('F10'), FOCUS_MOVED, ...keys('Down', 'Return'), FOCUS_MOVED],
      windowed: {windowed: true, steps: [...resize(800, 600), ...keys('F10'), FOCUS_MOVED]},
    },
  ),
  // Context menus, as libadwaita styles them: closed; a person's right click,
  // which opens
  // one at the pointer, then choosing an item, which closes it; the submenu;
  // a click, which presses the message rather than opening its menu; a
  // finger's long press, which opens the menu without pressing, then its tap
  // on an item; and the Menu key while the focus is in the message, which
  // opens the menu below it, then the keys, which move to its third item.
  ...screen(
    'ContextMenus',
    {expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      open: [
        ...OPEN_CONTEXT_MENU,
        'screenshot',
        ...click(RECEIVED_MENU_X, RECEIVED_MENU_ITEM_Y[0]),
        FOCUS_MOVED,
        'screenshot context-menus-choose',
      ],
      submenu: [...OPEN_CONTEXT_MENU, ...click(RECEIVED_MENU_X, RECEIVED_MENU_ITEM_Y[2])],
      press: click(...SENT_MESSAGE),
      'long-press': [
        ...longPress(...SENT_MESSAGE, 1000),
        FOCUS_MOVED,
        ...tap(SENT_MENU_X, SENT_MENU_ITEM_Y[1]),
        FOCUS_MOVED,
      ],
      keys: [...keys('Tab', 'Menu'), FOCUS_MOVED, ...keys('Down', 'Down')],
    },
  ),
  // Popovers of React content, as libadwaita styles them: closed; the menu
  // button's popover, open,
  // slid inside the window, its tree a popover's; Zoom In twice, which keeps
  // it open; Reset, which closes it (usePopover); Escape, which closes it and
  // gives the button the focus back; a press outside it, which closes it;
  // the keyboard in it, Tab to Zoom In and Space, its keys listed; a
  // finger's tap on a color in the swatch's popover, which closes it; the
  // swatch's popover, below it, and choosing a color, which closes it; and
  // the details' popover, which Escape asks to close but the screen keeps,
  // so it shows again, until Done.
  ...screen(
    'Popovers',
    {expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      open: [...OPEN_ZOOM, 'screenshot', 'tree'],
      zoom: [...OPEN_ZOOM, ...click(...ZOOM_IN), ...click(...ZOOM_IN)],
      reset: [...OPEN_ZOOM, ...click(...ZOOM_IN), ...click(...ZOOM_RESET), FOCUS_MOVED],
      escape: [...OPEN_ZOOM, ...keys('Escape'), FOCUS_MOVED, 'tree'],
      outside: [...OPEN_ZOOM, ...click(400, 400), FOCUS_MOVED],
      keys: [...OPEN_ZOOM, ...keys('Tab', 'space')],
      touch: [...click(...SWATCH), FOCUS_MOVED, ...tap(...GREEN), FOCUS_MOVED],
      color: [
        ...click(...SWATCH),
        FOCUS_MOVED,
        'screenshot',
        'tree',
        ...click(...GREEN),
        FOCUS_MOVED,
        'screenshot popovers-color-chosen',
      ],
      // The pointer leaves Details first: whether Details is hovered once
      // the popover shows again depends on whether the pointer's return to
      // the window, as the popover closes, comes before it shows.
      kept: [
        ...click(...DETAILS),
        FOCUS_MOVED,
        AWAY,
        ...keys('Escape'),
        wait(300),
        'screenshot',
        ...click(...DONE),
        FOCUS_MOVED,
        'screenshot popovers-kept-done',
      ],
    },
  ),
  // Real GtkDropDowns, as libadwaita styles them: Sort By open, its popover a
  // list box of the
  // items, below it; a click on Size, which the app follows, and whose width
  // Sort By takes; the keyboard: Tab to Sort By, Space, Down twice, and Return;
  // Return, which opens it too, then Escape, which closes it without
  // choosing; the item already chosen, which the app doesn't hear of; View,
  // which turns back to Grid, as its value stays; the disabled Quality, which
  // doesn't open; and Sort By's items changing, which keep Name, renamed, or
  // show the first, Title, once Date Added, the chosen one, is gone, which
  // a development build reports in LogBox.
  ...screen(
    'DropDowns',
    {expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      open: [
        ...OPEN_SORT,
        'screenshot',
        'tree',
        ...click(DROP_DOWN_ITEM_X, SORT_ITEM_Y[2]),
        FOCUS_MOVED,
        AWAY,
        'screenshot drop-downs-chosen',
        'tree drop-downs-chosen',
      ],
      keyboard: [AWAY, ...keys('Tab', 'space'), FOCUS_MOVED, ...keys('Down', 'Down', 'Return')],
      escape: [AWAY, ...keys('Tab', 'Return'), FOCUS_MOVED, ...keys('Down', 'Escape'), FOCUS_MOVED],
      same: [...OPEN_SORT, ...click(DROP_DOWN_ITEM_X, SORT_ITEM_Y[0]), FOCUS_MOVED, AWAY],
      ignored: [
        ...click(...VIEW),
        FOCUS_MOVED,
        ...click(DROP_DOWN_ITEM_X, VIEW_ITEM_Y[1]),
        FOCUS_MOVED,
        AWAY,
      ],
      disabled: [...click(...QUALITY), AWAY],
      items: [...click(...CHANGE_SORTS), AWAY],
      'items-removed': {
        dev: true,
        expectedErrors: ['DropDown "Sort By" has no item with the value "date"'],
        steps: [
          ...OPEN_SORT,
          ...click(DROP_DOWN_ITEM_X, SORT_ITEM_Y[1]),
          FOCUS_MOVED,
          ...click(...CHANGE_SORTS),
          AWAY,
        ],
      },
    },
  ),
  // Action rows, with the pointer away from them; a person's click on the
  // activatable row, which shows a suffix before its arrow, and on the first
  // row's button, which the row leaves to it; activated again, after the
  // double-click time (a double click activates once, as GTK has it), it
  // removes that suffix; and the keyboard: Tab to the first row, Down to the
  // activatable one, and Space, which activates it. The inactive row ignores
  // Return.
  ...screen(
    'ActionRow',
    {},
    {
      '': ['screenshot', 'tree'],
      activate: [...click(200, 136), ...click(333, 81), AWAY, 'screenshot', 'tree'],
      'activate-twice': [...click(200, 136), wait(600), ...click(200, 136), AWAY],
      keyboard: [AWAY, ...keys('Tab', 'Return', 'Down', 'space')],
    },
  ),
  // Switch rows: a click on the first row's title, or on its switch, turns it
  // on, as the app follows; the second turns back off, as its value stays;
  // the disabled third takes no click. Space toggles the focused row.
  ...screen(
    'SwitchRow',
    {},
    {
      '': ['screenshot', 'tree'],
      toggle: [...click(200, 81), AWAY, 'screenshot', 'tree'],
      switch: [...click(350, 81), AWAY],
      ignored: [...click(200, 136), ...click(200, 191), AWAY],
      keyboard: [AWAY, ...keys('Tab', 'space')],
    },
  ),
  // Combo rows: a click on Theme opens its popover, below its end, and a
  // click on Dark chooses it, which the app follows; the keyboard: Tab to
  // Theme, Space, Down twice, and Return; Return, which opens it too, then
  // Escape, which closes it without choosing; the item already chosen, which
  // the app doesn't hear of; Language's search, which filters its items as a
  // person types, then Down to the one left, and Return, which chooses it;
  // Sort By, which turns back to Name, as its value stays; the disabled
  // Quality, which doesn't open; and Theme's items changing, which keep
  // Follow System, renamed, or show the first, Automatic, once Light, the
  // chosen one, is gone, which a development build reports in LogBox.
  ...screen(
    'ComboRow',
    {expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      choose: [
        ...OPEN_THEME,
        'screenshot',
        ...click(THEME_X, THEME_ITEM_Y[2]),
        FOCUS_MOVED,
        AWAY,
        'screenshot combo-row-chosen',
        'tree',
      ],
      keyboard: [AWAY, ...keys('Tab', 'space'), FOCUS_MOVED, ...keys('Down', 'Down', 'Return')],
      escape: [AWAY, ...keys('Tab', 'Return'), FOCUS_MOVED, ...keys('Down', 'Escape'), FOCUS_MOVED],
      same: [...OPEN_THEME, ...click(THEME_X, THEME_ITEM_Y[0]), FOCUS_MOVED, AWAY],
      search: [
        ...click(200, 136),
        FOCUS_MOVED,
        ...text('Sv'),
        // The search entry's delay, after which the popover filters.
        wait(500),
        'screenshot',
        ...keys('Down', 'Return'),
        FOCUS_MOVED,
        AWAY,
        'screenshot combo-row-searched',
      ],
      ignored: [...click(200, 191), FOCUS_MOVED, ...click(350, 271), FOCUS_MOVED, AWAY],
      disabled: [...click(200, 245), AWAY],
      items: [...click(204, 344), AWAY],
      'items-removed': {
        dev: true,
        expectedErrors: ['ComboRow "Theme" has no item with the value "light"'],
        steps: [
          ...OPEN_THEME,
          ...click(THEME_X, THEME_ITEM_Y[1]),
          FOCUS_MOVED,
          ...click(204, 344),
          AWAY,
        ],
      },
    },
  ),
  // Pressables in an activatable row take their own clicks, as a GtkButton in
  // one does, and the row doesn't activate; a disabled one takes none, and
  // the row does, as it does for an insensitive GtkButton.
  ...screen(
    'PressableInRow',
    {},
    {
      '': ['screenshot'],
      edit: [...click(256, 51), AWAY, 'screenshot'],
      locked: [...click(334, 51), AWAY, 'screenshot'],
    },
  ),
  // Boxed lists of entry rows; a person's typing in an entry row, with
  // JavaScript controlling the text, and Return, which submits and leaves the
  // row, as a TextInput does; a row shown above the focused one, which keeps
  // the keyboard: the password's fifth character goes in it; and the
  // password row's peek button, which shows the password.
  ...screen(
    'BoxedList',
    {},
    {
      '': ['screenshot', 'tree'],
      input: [...click(100, 81), ...text('555123\n')],
      insert: [...click(100, 136), ...text('abcd'), ...text('e'), 'screenshot', 'tree'],
      peek: [
        ...click(100, 136),
        ...text('ab'),
        ...click(353, 136),
        // The button's tooltip, once it shows, after GTK's hover delay.
        wait(500),
      ],
    },
  ),
  // A preferences page's groups: a person's typing in an entry row, which
  // shows a row above it that keeps the keyboard, the e going in it; rows
  // added between others; a ListBoxRow of the app's own the group's list
  // activates; and Down from a group's last row, which moves the focus to
  // the next group, as in libadwaita's lists.
  ...screen(
    'PreferencesPage',
    {},
    {
      '': ['screenshot', 'tree'],
      insert: [...click(300, 207), ...text('abcd'), ...text('e'), 'screenshot', 'tree'],
      add: [...click(630, 90), ...click(630, 90), AWAY],
      activate: [...click(300, 376), ...keys('Down'), AWAY],
    },
  ),
  // Preferences groups outside a page, as tall as GTK makes them, one with
  // its rows apart, and a switch row a click toggles.
  ...screen(
    'PreferencesGroup',
    {},
    {'': ['screenshot', 'tree'], toggle: [...click(200, 108), AWAY]},
  ),
  // Avatars: initials at several sizes, in the colors their names pick, icons,
  // a photo, and one that fails to load; a person's click that removes the
  // photo, after which its initials show.
  ...screen('Avatar', {}, {'': ['screenshot', 'tree'], 'remove-photo': click(92, 217)}),
  // Progress bars: empty, half, full, clamped past either end, with text,
  // filling a box and sized by their style, in light and dark; two clicks on
  // Advance move a bar to a half, and Tab then Space, to a quarter.
  ...screen(
    'ProgressBar',
    {},
    {
      '': ['screenshot', 'tree'],
      dark: {colorScheme: 'dark', steps: []},
      advance: [...click(72, 248), ...click(72, 248), 'screenshot', 'tree'],
      keyboard: [...keys('Tab', 'space'), 'tree'],
    },
  ),
  // Banners: one under a header bar, as a toolbar view's second top bar, one
  // in the content, whose title wraps, and a hidden one, which takes no room.
  // Reconnect hides the first, which moves the content up, and Go Offline
  // shows it again, as before; with the desktop's animations on, it slides
  // out and in, and ends the same, once each slide has had the time to end,
  // as a slow frame can make the app look settled before its last one. Tab
  // reaches Reconnect, which Enter presses.
  ...screen(
    'Banner',
    {},
    {
      '': ['screenshot', 'tree'],
      reconnect: [
        ...click(...RECONNECT),
        'screenshot',
        'tree',
        ...click(...GO_OFFLINE),
        'screenshot banner',
      ],
      animated: {
        animations: true,
        steps: [
          ...click(...RECONNECT),
          wait(500),
          'screenshot banner-reconnect',
          ...click(...GO_OFFLINE),
          wait(500),
          'screenshot banner',
        ],
      },
      keyboard: [...keys('Tab', 'Return'), 'screenshot banner-reconnect'],
    },
  ),
  // libadwaita's cards: in light, dark and high contrast; the activatable one
  // under the pointer, held down, then pressed by a click, a finger, and
  // Space once Tab has given it the keyboard focus, which shows the ring.
  ...screen(
    'Card',
    {},
    {
      '': ['screenshot', 'tree'],
      dark: {colorScheme: 'dark', steps: []},
      'high-contrast': {highContrast: true, steps: []},
      hover: [move(408, 74)],
      held: [
        move(408, 74),
        {type: 'button', button: 'left', pressed: true},
        'screenshot',
        {type: 'button', button: 'left', pressed: false},
        AWAY,
        'screenshot card-held-released',
      ],
      press: [...click(408, 74), ...tap(408, 74), AWAY],
      keyboard: [
        ...keys('Tab'),
        'screenshot',
        ...keys('space'),
        'screenshot card-keyboard-pressed',
      ],
    },
  ),
  ...screen(
    'Dialog',
    {},
    {
      // Each ends with its dialog closed, once the app has settled: closing
      // the window would first ask to close an open dialog, as libadwaita
      // has it, and leave the window open.
      // The sized dialog, then a press in it, then Escape, which asks to
      // close it: the screen closes it.
      sized: [
        ...click(104, 44),
        'screenshot',
        'tree',
        ...click(324, 270),
        ...keys('Escape'),
        'screenshot dialog-sized-closed',
      ],
      // Its close button asks too; its Done button closes it.
      'close-button': [...click(104, 44), ...click(557, 202)],
      done: [...click(104, 44), ...click(324, 334)],
      // The dialog as large as what it holds, which the screen keeps open
      // when Escape asks to close it, until its Close button.
      fitted: [
        ...click(104, 108),
        'screenshot',
        'tree',
        ...keys('Escape'),
        'screenshot dialog-fitted-kept',
        ...click(392, 322),
        'screenshot dialog-fitted-closed',
      ],
    },
  ),
  ...screen(
    'ToastOverlay',
    {},
    {
      // A toast with a button, which screen readers announce, once they have
      // read the window, then its button, which dismisses it.
      '': [
        'tree toast-overlay-none',
        ...click(104, 44),
        'screenshot',
        'tree',
        ...click(...UNDO),
        'screenshot toast-overlay-undone',
      ],
      // Toasts wait their turn, but a high-priority one shows at once, ahead
      // of the one that showed. Escape, with the keyboard focus in the
      // overlay, closes each, and the next shows: the one that showed, then
      // the one that waited.
      queue: [
        ...click(104, 108),
        'screenshot',
        ...click(104, 172),
        'screenshot toast-overlay-queue-urgent',
        ...keys('Tab'),
        ...keys('Escape'),
        'screenshot toast-overlay-queue-first',
        ...keys('Escape'),
        'screenshot toast-overlay-queue-second',
      ],
      // A toast goes after its timeout.
      timeout: [
        ...click(104, 236),
        'screenshot',
        wait(1500),
        'screenshot toast-overlay-timeout-gone',
      ],
      // The app dismisses a toast.
      dismiss: [...click(104, 44), ...click(104, 300), 'screenshot'],
    },
  ),
  ...screen(
    'ToggleGroup',
    {},
    {
      // Toggle groups: labels in the header bar, flat icons, round toggles,
      // one of them disabled, and a vertical group.
      '': ['screenshot', 'tree'],
      // The user makes Month active, which the group keeps, as the app
      // follows, or not, as it does not: Week is active again.
      switch: click(453, 22),
      ignored: [...click(104, 295), ...click(453, 22)],
      // Grid, in the flat group, which the vertical one follows; the
      // disabled Large, which stays off; and Medium size.
      toggles: [...click(78, 87), ...click(320, 144), ...click(202, 144)],
    },
  ),
  // Toggle buttons: in the header bar, icons, which it makes flat, the
  // sidebar's on; in the content, labels, one of them disabled and on, flat
  // icons, a pill and a circle, in light and dark.
  ...screen(
    'ToggleButtons',
    {},
    {
      '': ['screenshot', 'tree'],
      dark: {colorScheme: 'dark', steps: []},
      // Bold, which the flat Bold follows; Ignored, which stays off, as the
      // app ignores it; and the search toggle.
      toggle: [...click(57, 87), ...click(147, 87), ...click(737, 22), 'screenshot', 'tree'],
      // Tab, to the sidebar toggle, and Space, which turns it off.
      keyboard: [...keys('Tab', 'space'), 'tree'],
    },
  ),
  // A search bar under a header bar: hidden; shown by its toggle, in light
  // and dark; typing in the window, which opens it and filters the contacts;
  // Escape, which closes and clears it, and gives Add Contact the focus back;
  // typing in another text field, Ctrl+F, no results, and typing on another
  // page, which opens nothing.
  ...screen(
    'SearchBars',
    {},
    {
      '': ['screenshot', 'tree'],
      dark: {colorScheme: 'dark', steps: [...click(737, 22), ...text('al')]},
      // The toggle, then what's typed in the entry, which has the focus, and
      // the toggle again, which hides it.
      toggle: [...click(737, 22), ...text('al'), 'screenshot', ...click(737, 22), 'tree'],
      // Add Contact has the focus.
      type: [...click(397, 87), ...text('al'), 'screenshot', 'tree'],
      escape: [...click(397, 87), ...text('al'), ...keys('Escape'), 'screenshot', 'tree'],
      'other-field': [...click(174, 87), ...text('hi'), 'tree'],
      // Ctrl+F from the Note entry, and Escape, which gives it the focus back.
      shortcut: [
        ...click(174, 87),
        ...keys('Control+f'),
        ...text('ada'),
        ...keys('Escape'),
        'tree',
      ],
      'no-results': [...keys('Control+f'), ...text('zz')],
      // Ada Lovelace's page, where typing starts no search, and Escape, which
      // goes back.
      page: [...click(89, 161), wait(500), ...text('ada'), ...keys('Escape'), wait(500), 'tree'],
    },
  ),
  // A status page, and a person's clicks on the button it holds.
  ...screen(
    'StatusPage',
    {},
    {'': ['screenshot', 'tree'], press: [...click(400, 424), ...click(400, 424)]},
  ),
  // A toolbar view: a header bar, the content at the size GTK gives it, and a
  // bottom bar, hidden from assistive technologies, which stays hidden once
  // the press makes the toolbar view a landmark.
  ...screen(
    'Toolbar',
    {},
    {
      '': ['screenshot', 'tree'],
      press: [...click(104, 91), 'screenshot', 'tree'],
      'large-text': {textScale: 1.25, steps: []},
    },
  ),
  // The switch adds a second top bar, which makes libadwaita's header bar
  // shorter, then removes it, which makes it as tall again. Clicked twice
  // within the double-click time, it takes both clicks, as a header bar's
  // GtkButton does, where the header bar would take them as its own double
  // click. The content's button, with the keyboard focus, adds the second
  // bar, which moves the content and leaves it the focus: Enter again removes
  // it.
  ...screen(
    'ToolbarBars',
    {},
    {
      '': [],
      second: [
        ...click(706, 23),
        'screenshot',
        ...click(706, 20),
        'screenshot toolbar-bars-removed',
      ],
      'double-click': [...click(706, 23), ...click(706, 20), 'screenshot toolbar-bars-removed'],
      focus: keys('Tab', 'Tab', 'Return', 'Return'),
    },
  ),
  // A toolbar view's bars hidden: the content takes the window, and the bars
  // leave the accessibility tree; then shown again. With the content extended
  // to both edges, under the bars, hiding them leaves it where it is.
  ...screen(
    'ToolbarReveal',
    {},
    {
      '': ['screenshot', 'tree'],
      hidden: [
        ...click(72, 87),
        'screenshot',
        'tree',
        ...click(72, 41),
        'screenshot toolbar-reveal',
      ],
      extended: [
        ...click(180, 87),
        'screenshot',
        ...click(72, 87),
        'screenshot toolbar-reveal-extended-hidden',
      ],
    },
  ),
  // A header bar with what it shows at its start and end, centered in it;
  // presses on its start and end; the switch, which makes the start's button
  // taller, and the header bar with it, then short again; and Tab through the
  // start, then the end: the switch, then the button, which Enter presses.
  ...screen(
    'HeaderBar',
    {},
    {
      '': ['screenshot', 'tree'],
      press: [...click(54, 23), ...click(706, 23)],
      tall: [...click(629, 23), 'screenshot', ...click(629, 38), 'screenshot header-bar-short'],
      focus: keys('Tab', 'Tab', 'Tab', 'Return'),
    },
  ),
  // A title widget of React content, as large as it is, centered.
  ...screen('HeaderBarTitle', {}, {'': ['screenshot', 'tree']}),
  // A switch alone in a header bar, which GTK measures where it is, with
  // libadwaita's margins there, and one in the content, without them.
  ...screen('HeaderBarSwitch', {}, {'': []}),
  // Each child of a header bar's start and end in a slot of its own, which
  // libadwaita spaces. Enter on the toggle shows a box before it, which moves
  // it, keeping the keyboard focus, and one before the end's box; Enter again
  // hides them.
  ...screen(
    'HeaderBarSlots',
    {},
    {
      '': [],
      add: [
        ...keys('Tab', 'Return'),
        'screenshot',
        ...keys('Return'),
        'screenshot header-bar-slots-remove',
      ],
    },
  ),
  // The apps the API reference shows on the components' pages, at scale 2,
  // light and dark: a profile, preferences, empty playlists, downloads, a
  // dialog over notes, an album, and recipes with a view switcher bar, then, for
  // GTK's components, an album's buttons, a note's toggle buttons, albums searched for, a sign-in's
  // entries, lists of playlists and albums, and a forecast's SVGs, and for the
  // Styling guide, an activity in the theme's colors. The dialog
  // closes with Escape, once a click on its title gives it the keyboard, as
  // the window would first ask it to.
  ...[
    'ReferenceProfile',
    'ReferencePreferences',
    'ReferenceEmpty',
    'ReferenceBanner',
    'ReferenceProgress',
    'ReferenceAlbum',
    'ReferenceSwitcherBar',
    'ReferenceButtons',
    'ReferenceToggleButtons',
    'ReferenceSearchBar',
    'ReferenceEntries',
    'ReferenceLists',
    'ReferenceSvg',
    'ReferenceStyling',
    'ReferenceToast',
  ].flatMap(name => screen(name, {scale: 2}, {'': [], dark: {colorScheme: 'dark', steps: []}})),
  ...screen(
    'ReferenceRename',
    {scale: 2},
    {
      '': ['screenshot', ...CLOSE_REFERENCE_DIALOG],
      dark: {colorScheme: 'dark', steps: ['screenshot', ...CLOSE_REFERENCE_DIALOG]},
    },
  ),
  // The main menu open, and a track's context menu.
  ...screen(
    'ReferenceMenu',
    {scale: 2, expectedErrors: POPUP_ERRORS},
    {
      '': [...click(737, 23), FOCUS_MOVED],
      dark: {colorScheme: 'dark', steps: [...click(737, 23), FOCUS_MOVED]},
    },
  ),
  // The playback speed's popover open, and an album's.
  ...screen(
    'ReferencePopover',
    {scale: 2, expectedErrors: POPUP_ERRORS},
    {
      '': [...click(737, 23), FOCUS_MOVED],
      dark: {colorScheme: 'dark', steps: [...click(737, 23), FOCUS_MOVED]},
      album: [...click(140, 170), FOCUS_MOVED],
      'album-dark': {colorScheme: 'dark', steps: [...click(140, 170), FOCUS_MOVED]},
    },
  ),
  // The sort's drop-down open.
  ...screen(
    'ReferenceDropDown',
    {scale: 2, expectedErrors: POPUP_ERRORS},
    {
      '': [...click(50, 23), FOCUS_MOVED],
      dark: {colorScheme: 'dark', steps: [...click(50, 23), FOCUS_MOVED]},
    },
  ),
  ...screen(
    'ReferenceContextMenu',
    {scale: 2, expectedErrors: POPUP_ERRORS},
    {
      '': [...rightClick(300, 142), FOCUS_MOVED],
      dark: {colorScheme: 'dark', steps: [...rightClick(300, 142), FOCUS_MOVED]},
    },
  ),
  // The music app the website's home page shows in a design of an app's
  // own, under a header bar of its own, at scale 2, and what a screen reader
  // reads of it.
  ...screen('HomeBrand', WEBSITE_WINDOW, {'': ['screenshot', 'tree']}),
  // The music app once Fast Refresh has made its covers round, which the
  // website's home page shows after router-home-agent: Night Bus playing,
  // once its cover is clicked, at scale 2, light and dark.
  ...screen('HomeRefresh', WEBSITE_WINDOW, {
    '': [...click(711, 151)],
    dark: {colorScheme: 'dark', steps: [...click(711, 151)]},
  }),
];
