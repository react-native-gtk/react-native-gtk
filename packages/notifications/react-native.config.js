/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::notifications',
        packageHeader: 'rngtk-notifications/NotificationsPackage.h',
        packageFactory: 'rngtk::notifications::createPackage',
      },
    },
  },
};
