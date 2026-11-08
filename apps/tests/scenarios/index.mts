// The screenshot tests' scenarios, which harness/run.mts runs, an area's in
// each file.

import type {Scenario} from '../harness/scenario.mts';
import {LEGACY_SCENARIOS} from './legacy.mts';

export const SCENARIOS: Scenario[] = [...LEGACY_SCENARIOS];
