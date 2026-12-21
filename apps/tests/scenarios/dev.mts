// What React Native shows while developing, from Metro: LogBox, the loading
// banner, reloading, and the dev menu. Coordinates are documented in each
// screen.

import {click, keys, wait} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// The Reload screen once it has started, or started again, and React
// Native starting it again.
const SHOWN = 'until Reload screen: shown';
const STARTING = 'until Running "Reload"';
const DEV_MENU_SHOWN = 'until DevMenu screen: shown';
const OPEN_DEV_MENU = keys('Control+m');

export const DEV_SCENARIOS = [
  // LogBox's notifications of a warning and an error, its inspector, over the
  // app, for an uncaught error, and DevLoadingView's messages: a reload's,
  // and Fast Refresh's lost connection, then closed.
  ...screen(
    'DevSupport',
    {dev: true},
    {
      warning: click(124, 48),
      error: {expectedErrors: ['An error from the test'], steps: click(124, 112)},
      uncaught: {expectedErrors: ['Thrown from the test'], steps: click(124, 176)},
      message: click(124, 240),
      // Its Reload and Close buttons, then closed by Close, at (641, 85).
      disconnect: [
        ...click(124, 304),
        'screenshot',
        'tree',
        ...click(641, 85),
        'screenshot dev-support-disconnect-closed',
      ],
    },
  ),
  ...screen(
    'Reload',
    {dev: true},
    {
      // Pressed once, then reloaded: the app starts again, with no presses.
      button: [SHOWN, ...click(124, 48), ...click(124, 112), SHOWN],
      // Reloaded by Metro, as when r is pressed in its terminal, as soon as
      // it runs, before it may show: the app starts again.
      metro: {
        metroReload: true,
        expectedErrors: [
          // Reloaded as soon as it runs, the replaced instance is still
          // running the task that starts it, which no reload waits for. Its
          // network requests fail once the reload has taken the instance from
          // React Native's debugger, as on iOS.
          'React Native Runtime is shutting down',
        ],
        steps: [STARTING, STARTING, SHOWN],
      },
      // Reloaded by Metro while its JavaScript never returns: the app starts
      // again.
      'metro-hung': {
        metroReload: 'Reload screen: hanging',
        steps: [SHOWN, ...click(124, 176), SHOWN],
      },
    },
  ),
  // The dev menu: opened by Ctrl+M, Metro's d or DevMenu.show, and closed by
  // Escape.
  ...screen(
    'DevMenu',
    {dev: true, before: [DEV_MENU_SHOWN]},
    {
      '': [...OPEN_DEV_MENU, 'screenshot', 'tree'],
      // As Metro's terminal sends it, which the app gets in a moment.
      metro: ['metro devMenu', wait(500), 'screenshot dev-menu'],
      escape: [...OPEN_DEV_MENU, ...keys('Escape')],
      // Pressed once, then reloaded from the menu: the app starts again, with
      // no presses.
      reload: [...click(124, 48), ...OPEN_DEV_MENU, ...click(400, 321), DEV_MENU_SHOWN],
      // The Element Inspector, from the menu, inspecting the first button,
      // then checked in the menu; and gone after a reload, unchecked.
      inspector: [
        ...OPEN_DEV_MENU,
        ...click(400, 411),
        wait(500),
        ...click(124, 48),
        wait(500),
        'screenshot',
        ...OPEN_DEV_MENU,
        'screenshot dev-menu-inspector-checked',
        ...click(400, 321),
        DEV_MENU_SHOWN,
        ...OPEN_DEV_MENU,
        'screenshot dev-menu-inspector-reloaded',
      ],
      // Fast Refresh, turned off, stays off after a reload.
      'fast-refresh': [
        ...OPEN_DEV_MENU,
        ...click(400, 381),
        ...OPEN_DEV_MENU,
        ...click(400, 321),
        DEV_MENU_SHOWN,
        ...OPEN_DEV_MENU,
      ],
      // The screen's item, chosen; then once again after a reload, as the
      // app adds it again.
      'app-item': [
        ...OPEN_DEV_MENU,
        'screenshot',
        ...click(400, 454),
        wait(500),
        'screenshot dev-menu-app-item-chosen',
        ...OPEN_DEV_MENU,
        ...click(400, 321),
        DEV_MENU_SHOWN,
        ...OPEN_DEV_MENU,
        ...click(400, 454),
        wait(500),
        'screenshot dev-menu-app-item-reloaded',
      ],
      // DevMenu.show, which the screen's button calls.
      show: [...click(124, 246), wait(500)],
      // The screen's own Ctrl+M takes it.
      'app-shortcut': [...click(124, 112), ...OPEN_DEV_MENU],
      // From the bundle, without Metro: what doesn't need it.
      bundle: {dev: false, steps: OPEN_DEV_MENU},
    },
  ),
];
