/**
 * Runs after upstream's setup: the mocks of each @react-native-gtk package with
 * native code, which each keeps next to that code, in its jest/setup.js. The
 * platform's first, then those of the packages the app has.
 */

'use strict';

require('@react-native-gtk/gtk/jest/setup');

for (const name of ['@react-native-gtk/adwaita']) {
  let installed = true;
  try {
    require.resolve(`${name}/package.json`);
  } catch {
    installed = false;
  }
  if (installed) {
    require(`${name}/jest/setup`);
  }
}
