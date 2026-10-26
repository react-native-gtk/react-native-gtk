/**
 * The tests app's React Native configuration.
 */

'use strict';

module.exports = {
  dependencies: {
    // Its screens use the Adwaita package's components, which
    // rngtk-adwaita-host runs them with. The app's own executable, which
    // links the tests' package, is no Adwaita app.
    '@react-native-gtk/adwaita': {platforms: {gtk: null}},
  },
};
