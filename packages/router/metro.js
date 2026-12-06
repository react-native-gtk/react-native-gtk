/**
 * `withRouter(config)`, for an app's metro.config.js: lets Metro find the
 * routes, gives the router's entry the app's routes, name and URL schemes,
 * and keeps the routes' types up to date.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {defaultRoutesDirectory, generateRouteTypes} = require('./cli/routeTypes');

// What the router's entry imports the app's routes, name and schemes from.
const APP_MODULE = '@react-native-gtk/router/app';

// Writes the module the router's entry imports, in the app's
// .react-native-gtk/, which finds the routes from there, as require.context
// takes a path relative to its module. Returns its path.
function writeAppModule(root, routesDirectory) {
  const file = path.join(root, '.react-native-gtk/app.js');
  const routes = path.relative(path.dirname(file), path.resolve(root, routesDirectory));
  const text = [
    "// Written by @react-native-gtk/router's withRouter: the app's routes, name",
    "// and URL schemes, which the router's entry runs.",
    "import app from '../app.json';",
    '',
    `export const routes = require.context(${JSON.stringify(routes)}, true, /\\.[jt]sx?$/);`,
    'export const name = app.name;',
    'export const schemes = app.gtk?.schemes ?? [];',
    '',
  ].join('\n');
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text);
  }
  return file;
}

// The routes' types, or what's wrong with the routes, which Metro reports and
// runs on: the app shows the same error as it renders them.
function updateRouteTypes(root, routesDirectory) {
  try {
    generateRouteTypes(root, routesDirectory);
  } catch (error) {
    console.error(
      `@react-native-gtk/router: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

// Doesn't keep a one-off bundle's process running.
function watchRoutes(root, routesDirectory) {
  const directory = path.resolve(root, routesDirectory);
  if (!fs.existsSync(directory)) {
    return;
  }
  let timer = null;
  fs.watch(directory, {recursive: true, persistent: false}, () => {
    clearTimeout(timer);
    timer = setTimeout(() => updateRouteTypes(root, routesDirectory), 100);
    timer.unref();
  });
}

function withRouter(config) {
  const root = config.projectRoot ?? process.cwd();
  // `src/app` if there is one, and `app` otherwise, as in Expo Router.
  const routesDirectory = defaultRoutesDirectory(root);
  updateRouteTypes(root, routesDirectory);
  watchRoutes(root, routesDirectory);
  const appModule = writeAppModule(root, routesDirectory);
  const resolveRequest = config.resolver?.resolveRequest;
  return {
    ...config,
    resolver: {
      ...config.resolver,
      resolveRequest: (context, moduleName, platform) =>
        moduleName === APP_MODULE
          ? {type: 'sourceFile', filePath: appModule}
          : (resolveRequest ?? context.resolveRequest)(context, moduleName, platform),
    },
    transformer: {...config.transformer, unstable_allowRequireContext: true},
  };
}

module.exports = {withRouter};
