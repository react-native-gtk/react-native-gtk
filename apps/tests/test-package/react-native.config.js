/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk_test_package',
        packageHeader: 'test-package/TestPackage.h',
        packageFactory: 'testpackage::createTestPackage',
      },
    },
  },
};
