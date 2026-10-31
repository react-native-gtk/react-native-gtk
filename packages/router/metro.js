/**
 * `withRouter(config)`, for an app's metro.config.js: lets Metro find the
 * routes, and keeps their types up to date.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {generateRouteTypes} = require('./cli/routeTypes');

// Doesn't keep a one-off bundle's process running.
function watchRoutes(root, routesDirectory) {
  const directory = path.resolve(root, routesDirectory);
  if (!fs.existsSync(directory)) {
    return;
  }
  let timer = null;
  fs.watch(directory, {recursive: true, persistent: false}, () => {
    clearTimeout(timer);
    timer = setTimeout(() => generateRouteTypes(root, routesDirectory), 100);
    timer.unref();
  });
}

function withRouter(config, {routesDirectory = 'app'} = {}) {
  const root = config.projectRoot ?? process.cwd();
  generateRouteTypes(root, routesDirectory);
  watchRoutes(root, routesDirectory);
  return {
    ...config,
    transformer: {...config.transformer, unstable_allowRequireContext: true},
  };
}

module.exports = {withRouter};
