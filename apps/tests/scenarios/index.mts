// The screenshot tests' scenarios, which harness/run.mts runs, an area's in
// each file.

import type {Scenario} from '../harness/scenario.mts';
import {ADWAITA_SCENARIOS} from './adwaita.mts';
import {DESKTOP_SCENARIOS} from './desktop.mts';
import {DEV_SCENARIOS} from './dev.mts';
import {DIALOGS_SCENARIOS} from './dialogs.mts';
import {FOCUS_SCENARIOS} from './focus.mts';
import {LEGACY_SCENARIOS} from './legacy.mts';
import {NAVIGATION_SCENARIOS} from './navigation.mts';
import {POINTER_SCENARIOS} from './pointer.mts';
import {SCROLL_SCENARIOS} from './scroll.mts';
import {TEXT_INPUT_SCENARIOS} from './text-input.mts';
import {TEXT_SCENARIOS} from './text.mts';
import {VIEWS_SCENARIOS} from './views.mts';

export const SCENARIOS: Scenario[] = [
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
  ...LEGACY_SCENARIOS,
];
