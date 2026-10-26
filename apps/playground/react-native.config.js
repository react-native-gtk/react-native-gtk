/**
 * The playground's React Native configuration.
 */

'use strict';

module.exports = {
  dependencies: {
    // It shows the Adwaita package's header bar when rngtk-adwaita-host runs
    // it. Its own executable is no Adwaita app.
    '@react-native-gtk/adwaita': {platforms: {gtk: null}},
  },
};
