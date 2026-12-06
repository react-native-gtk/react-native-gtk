/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::portals',
        packageHeader: 'rngtk-portals/PortalsPackage.h',
        packageFactory: 'rngtk::portals::createPackage',
      },
    },
  },
};
