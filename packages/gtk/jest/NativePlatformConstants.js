'use strict';

const {version} = require('react-native/Libraries/Core/ReactNativeVersion');

// What the host's PlatformConstants gives (NativePlatformConstantsGtk): the
// GTK version apps require at least, 4.24, outside a Flatpak, on a system and
// desktop of no one's in particular.
module.exports = {
  __esModule: true,
  default: {
    getConstants: () => ({
      isTesting: false,
      reactNativeVersion: version,
      gtkVersion: '4.24.0',
      systemName: 'Linux',
      osVersion: null,
      desktop: null,
      isFlatpak: false,
    }),
  },
};
