// The screenshot tests' scenarios, which harness/run.mts runs, an area's in
// each file.

import type {Scenario} from '../harness/scenario.mts';
import {LEGACY_SCENARIOS} from './legacy.mts';
import {TEXT_SCENARIOS} from './text.mts';
import {VIEWS_SCENARIOS} from './views.mts';

export const SCENARIOS: Scenario[] = [...VIEWS_SCENARIOS, ...TEXT_SCENARIOS, ...LEGACY_SCENARIOS];
