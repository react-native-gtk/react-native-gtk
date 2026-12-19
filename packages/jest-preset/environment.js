/**
 * The tests' environment, as upstream's (react-native-env.js), on the Jest
 * the app has rather than the one upstream's preset depends on. It gives the
 * mocks whether the app's windows have a title bar (`__rngtkWindowTitleBar`):
 * as the `windowTitleBar` test environment option says, or the app's app.json.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {TestEnvironment} = require('jest-environment-node');

// What the app's app.json, in `rootDir`, gives as `gtk.window.titleBar`, or
// nothing without one.
function windowTitleBar(rootDir) {
  const appJsonPath = path.join(rootDir, 'app.json');
  if (!fs.existsSync(appJsonPath)) {
    return undefined;
  }
  return JSON.parse(fs.readFileSync(appJsonPath, 'utf8')).gtk?.window?.titleBar;
}

module.exports = class ReactNativeEnv extends TestEnvironment {
  customExportConditions = ['require', 'react-native'];

  constructor(config, context) {
    super(config, context);
    const {projectConfig} = config;
    this.global.__rngtkWindowTitleBar =
      projectConfig.testEnvironmentOptions?.windowTitleBar ?? windowTitleBar(projectConfig.rootDir);
  }
};
