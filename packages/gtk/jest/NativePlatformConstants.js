'use strict';

const {version} = require('../Libraries/Core/ReactNativeVersion');

// What the host's PlatformConstants gives, with the Android spec Platform.gtk.js reads:
// `Version` is the GTK version, here the one apps require at least, 4.24.
module.exports = {
  __esModule: true,
  default: {
    getConstants: () => ({
      isTesting: false,
      isDisableAnimations: false,
      reactNativeVersion: version,
      Version: 42400,
      Release: '4.24.0',
      Serial: '',
      Fingerprint: '',
      Model: '',
      ServerHost: '',
      uiMode: '',
      Brand: '',
      Manufacturer: '',
    }),
    getAndroidID: () => '',
  },
};
