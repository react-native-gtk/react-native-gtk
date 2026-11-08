// The scenarios not yet moved to an area's file, as the old table had them.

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
} from '../harness/input.mts';
import type {Scenario} from '../harness/scenario.mts';
import {POPUP_ERRORS, TEXT_VIEW_ERRORS} from './errors.mts';

// Coordinates are documented in each screen.
export const LEGACY_SCENARIOS: Scenario[] = [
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
  // How the router navigates, case by case: the screen logs each case that
  // fails as an error, which fails the scenario, then that it is done, and
  // shows how many passed.
  {
    name: 'router-conformance',
    screen: 'RouterConformance',
    app: 'adwaita',
    steps: ['until Router conformance: done', 'screenshot router-conformance'],
  },
  // A person's click on a Link, through Wayland.
  {
    name: 'router-input',
    screen: 'Router',
    input: click(104, 90),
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
];
