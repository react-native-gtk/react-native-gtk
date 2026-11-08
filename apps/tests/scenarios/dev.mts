// What React Native shows while developing, from Metro: LogBox, the loading
// banner, and reloading; and the host's development aids, which people check
// their changes with by hand. Coordinates are documented in each screen.

import {click} from '@react-native-gtk/driver';
import {screen} from '../harness/scenario.mts';
import {TEXT_VIEW_ERRORS} from './errors.mts';

// The Reload screen once it has started, or started again, and React
// Native starting it again.
const SHOWN = 'until Reload screen: shown';
const STARTING = 'until Running "Reload"';

export const DEV_SCENARIOS = [
  // LogBox's notifications of a warning and an error, its inspector, over the
  // app, for an uncaught error, and the loading banner.
  ...screen(
    'DevSupport',
    {dev: true},
    {
      warning: click(124, 48),
      error: {expectedErrors: ['An error from the test'], steps: click(124, 112)},
      uncaught: {
        expectedErrors: [
          'Thrown from the test',
          // React Native's leak checker checks the surface stopped before the
          // one that stops, which exit stops together, the app's and
          // LogBox's, before React has unmounted the first.
          '[LeakChecker] Surface with id: 1 has leaked',
        ],
        steps: click(124, 176),
      },
      banner: click(124, 240),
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
  // The development aids (DevelopmentAids.h) type, click, hover and move the
  // focus as a person's input does, which the steps start after: each draws
  // what the same input did in the scenarios with real input.
  ...screen(
    'TextInput',
    {name: 'development-aids', expectedErrors: TEXT_VIEW_ERRORS},
    {type: {environment: {RNGTK_TYPE: 'Hello GTK\n'}, steps: ['screenshot text-input-submit']}},
  ),
  ...screen(
    'Touch',
    {name: 'development-aids'},
    {click: {environment: {RNGTK_CLICK: '124,48;124,48;124,120'}, steps: ['screenshot touch']}},
  ),
  ...screen(
    'Hover',
    {name: 'development-aids'},
    {hover: {environment: {RNGTK_HOVER: '72,72;184,72;296,72'}, steps: ['screenshot hover']}},
  ),
  ...screen(
    'Focus',
    {name: 'development-aids'},
    {focus: {environment: {RNGTK_FOCUS: 'next;next;next;next'}, steps: ['screenshot focus']}},
  ),
];
