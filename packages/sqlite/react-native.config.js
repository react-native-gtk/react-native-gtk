/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::sqlite',
        packageHeader: 'rngtk-sqlite/SQLitePackage.h',
        packageFactory: 'rngtk::sqlite::createPackage',
      },
    },
  },
};
