/**
 * Registers `gtk` as a React Native platform.
 *
 * The CLI reads this file from every dependency of an app. `projectConfig` and
 * `dependencyConfig` read the app and its native packages, which
 * `generate-gtk` links into the app's build. On gtk, `react-native` resolves
 * with the platform's modules in place of those they replace through the
 * app's Metro config (metro-config), as the CLI bundles for `--platform gtk`.
 */

'use strict';

const {projectConfig, dependencyConfig} = require('./cli/config');

module.exports = {
  platforms: {
    gtk: {
      projectConfig,
      dependencyConfig,
    },
  },
  commands: [
    require('./cli/build'),
    require('./cli/drive'),
    require('./cli/generate'),
    require('./cli/init'),
    require('./cli/run'),
  ],
};
