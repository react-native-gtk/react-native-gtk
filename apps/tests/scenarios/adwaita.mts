// libadwaita's widgets, and GTK's that it styles: menus, rows, lists,
// avatars, spinners, status pages, toolbars and header bars, with a person's
// mouse, finger and keyboard. MenuButtons and ContextMenus run in both apps;
// their cases that run in both end in -gtk and -adwaita. Coordinates are
// documented in each screen.

import {FOCUS_MOVED, click, keys, longPress, rightClick, tap} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';
import {POPUP_ERRORS} from './errors.mts';

// A menu's items take a click only from some time after the menu opens:
// clicks at 200 ms do nothing, at 300 ms they work. Neither GtkPopover,
// GtkPopoverMenu nor GtkModelButton waits on purpose; why is still open.
const MENU_READY = 'wait 300';

// The menu button screen's main menu button, and where its menu shows its
// items, once open: a point inside them, and the middle of each, top to
// bottom.
const MAIN_MENU: [number, number] = [759, 41];
const MENU_X = 700;
const MENU_ITEM_Y = [91, 123, 155, 200, 232, 277, 309];
// Opens the main menu, in a popup, which takes the keyboard.
const OPEN_MENU = [...click(...MAIN_MENU), FOCUS_MOVED, MENU_READY];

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
const OPEN_CONTEXT_MENU = [...rightClick(...RECEIVED_MESSAGE), FOCUS_MOVED, MENU_READY];

export const ADWAITA_SCENARIOS = [
  // Real GtkMenuButtons, as GTK's own theme styles them, with the main menu
  // open.
  ...screen('MenuButtons', {expectedErrors: POPUP_ERRORS}, {'open-gtk': OPEN_MENU}),
  // As libadwaita styles them: closed; a person opening the main menu, then
  // choosing an item, which closes it; checking the check mark and opening
  // the menu again; opening the submenu; and F10, which opens the main menu,
  // then the keys, which choose its second item.
  ...screen(
    'MenuButtons',
    {app: 'adwaita', expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      'open-adwaita': [
        ...OPEN_MENU,
        'screenshot',
        ...click(MENU_X, MENU_ITEM_Y[0]),
        FOCUS_MOVED,
        'screenshot menu-buttons-choose',
      ],
      check: [...OPEN_MENU, ...click(MENU_X, MENU_ITEM_Y[3]), FOCUS_MOVED, ...OPEN_MENU],
      submenu: [...OPEN_MENU, ...click(MENU_X, MENU_ITEM_Y[4])],
      keys: [...keys('F10'), FOCUS_MOVED, ...keys('Down', 'Return'), FOCUS_MOVED],
    },
  ),
  // A context menu, as GTK's own theme styles it, open at the pointer.
  ...screen('ContextMenus', {expectedErrors: POPUP_ERRORS}, {'open-gtk': OPEN_CONTEXT_MENU}),
  // As libadwaita styles them: closed; a person's right click, which opens
  // one at the pointer, then choosing an item, which closes it; the submenu;
  // a click, which presses the message rather than opening its menu; a
  // finger's long press, which opens the menu without pressing, then its tap
  // on an item; and the Menu key while the focus is in the message, which
  // opens the menu below it, then the keys, which move to its third item.
  ...screen(
    'ContextMenus',
    {app: 'adwaita', expectedErrors: POPUP_ERRORS},
    {
      '': ['screenshot', 'tree'],
      'open-adwaita': [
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
        MENU_READY,
        ...tap(SENT_MENU_X, SENT_MENU_ITEM_Y[1]),
        FOCUS_MOVED,
      ],
      keys: [...keys('Tab', 'Menu'), FOCUS_MOVED, ...keys('Down', 'Down')],
    },
  ),
];
