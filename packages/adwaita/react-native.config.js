/**
 * What apps link of this package, through `react-native autolink-gtk`.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::adwaita',
        packageHeader: 'rngtk-adwaita/AdwaitaPackage.h',
        packageFactory: 'rngtk::adwaita::createPackage',
      },
    },
  },
};
