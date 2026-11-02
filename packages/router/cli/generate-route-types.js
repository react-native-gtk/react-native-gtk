#!/usr/bin/env node
/**
 * `generate-route-types [directory]`: writes the types of the routes in the
 * app's directory (`src/app` if there is one, and `app` otherwise), as `withRouter` does while Metro runs.
 * For type-checking without Metro.
 */

'use strict';

const {generateRouteTypes} = require('./routeTypes');

generateRouteTypes(process.cwd(), process.argv[2]);
