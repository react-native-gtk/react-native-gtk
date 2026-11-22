/**
 * The tests' environment, as upstream's (react-native-env.js), on the Jest
 * the app has rather than the one upstream's preset depends on.
 */

'use strict';

const {TestEnvironment} = require('jest-environment-node');

module.exports = class ReactNativeEnv extends TestEnvironment {
  customExportConditions = ['require', 'react-native'];
};
