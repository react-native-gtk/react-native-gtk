#!/usr/bin/env node
/**
 * `generate-route-types`: writes the types of the app's routes, in `src/app`
 * if there is one, and `app` otherwise, as `withRouter` does while Metro
 * runs. For type-checking without Metro.
 */

'use strict';

const {generateRouteTypes} = require('./routeTypes');

generateRouteTypes(process.cwd());
