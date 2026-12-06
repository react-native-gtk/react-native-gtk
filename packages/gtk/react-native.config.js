/**
 * Registers `gtk` as a React Native platform.
 *
 * The CLI reads this file from every dependency of an app. Because
 * `npmPackageName` is set, Metro rewrites `react-native` and `react-native/*`
 * imports to this package whenever it bundles for `--platform gtk`.
 * `projectConfig` and `dependencyConfig` read the app and its native packages,
 * which `generate-gtk` links into the app's build.
 */

'use strict';

const {projectConfig, dependencyConfig} = require('./cli/config');

module.exports = {
  platforms: {
    gtk: {
      npmPackageName: '@react-native-gtk/gtk',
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
