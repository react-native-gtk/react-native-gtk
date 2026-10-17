/**
 * Registers `gtk` as a React Native platform.
 *
 * The CLI reads this file from every dependency of an app. Because
 * `npmPackageName` is set, Metro rewrites `react-native` and `react-native/*`
 * imports to this package whenever it bundles for `--platform gtk`.
 */

'use strict';

module.exports = {
  platforms: {
    gtk: {
      npmPackageName: '@melix99/react-native-gtk',
      // Native project and autolinking support come with the host build.
      projectConfig: () => null,
      dependencyConfig: () => null,
    },
  },
};
