/**
 * Registers `gtk` as a React Native platform.
 *
 * The CLI reads this file from every dependency of an app. Because
 * `npmPackageName` is set, Metro rewrites `react-native` and `react-native/*`
 * imports to this package whenever it bundles for `--platform gtk`.
 * `projectConfig` and `dependencyConfig` find the app's native project and
 * its native packages, which `autolink-gtk` links.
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
    require('./cli/agents'),
    require('./cli/autolink'),
    require('./cli/build'),
    require('./cli/drive'),
    require('./cli/init'),
    require('./cli/run'),
  ],
};
