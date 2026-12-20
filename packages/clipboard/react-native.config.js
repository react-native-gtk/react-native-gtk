/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::clipboard',
        packageHeader: 'rngtk-clipboard/ClipboardPackage.h',
        packageFactory: 'rngtk::clipboard::createPackage',
      },
    },
  },
};
