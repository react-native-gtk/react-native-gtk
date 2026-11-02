/**
 * What apps link of this package, through `react-native autolink-gtk`.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::file-system',
        packageHeader: 'rngtk-file-system/FileSystemPackage.h',
        packageFactory: 'rngtk::file_system::createPackage',
      },
    },
  },
};
