/**
 * What apps link of this package, through `react-native autolink-gtk`.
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
