/**
 * What apps link of this package, through `react-native autolink-gtk`.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::adwaita',
        packageHeader: 'react-native-adwaita/AdwaitaPackage.h',
        packageFactory: 'rngtk::createAdwaitaPackage',
      },
    },
  },
};
