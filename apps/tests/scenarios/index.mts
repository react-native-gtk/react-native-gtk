// The screenshot tests' scenarios, which harness/run.mts runs, an area's in
// each file.

import type {Scenario} from '../harness/scenario.mts';
import {ADWAITA_SCENARIOS} from './adwaita.mts';
import {DESKTOP_SCENARIOS} from './desktop.mts';
import {DEV_SCENARIOS} from './dev.mts';
import {DIALOGS_SCENARIOS} from './dialogs.mts';
import {FOCUS_SCENARIOS} from './focus.mts';
import {NAVIGATION_SCENARIOS} from './navigation.mts';
import {POINTER_SCENARIOS} from './pointer.mts';
import {ROUTER_SCENARIOS} from './router.mts';
import {SCROLL_SCENARIOS} from './scroll.mts';
import {TEXT_INPUT_SCENARIOS} from './text-input.mts';
import {TEXT_SCENARIOS} from './text.mts';
import {VIEWS_SCENARIOS} from './views.mts';

// The router's first, as its conformance takes the longest of any scenario,
// and the workers take them in this order.
export const SCENARIOS: Scenario[] = [
  ...ROUTER_SCENARIOS,
  ...VIEWS_SCENARIOS,
  ...TEXT_SCENARIOS,
  ...TEXT_INPUT_SCENARIOS,
  ...POINTER_SCENARIOS,
  ...FOCUS_SCENARIOS,
  ...SCROLL_SCENARIOS,
  ...DIALOGS_SCENARIOS,
  ...DESKTOP_SCENARIOS,
  ...DEV_SCENARIOS,
  ...ADWAITA_SCENARIOS,
  ...NAVIGATION_SCENARIOS,
];
