'use strict';

// What the host's DeviceInfo gives, for a window of 800 by 600 on a desktop
// of 1920 by 1080, at scale 1, as the screenshot tests and drive-gtk have them,
// rather than upstream's phone.
module.exports = {
  __esModule: true,
  default: {
    getConstants: () => ({
      Dimensions: {
        window: {width: 800, height: 600, scale: 1, fontScale: 1},
        screen: {width: 1920, height: 1080, scale: 1, fontScale: 1},
      },
    }),
  },
};
