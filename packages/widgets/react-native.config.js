/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::widgets',
        packageHeader: 'rngtk-widgets/WidgetsPackage.h',
        packageFactory: 'rngtk::widgets::createPackage',
      },
    },
  },
};
