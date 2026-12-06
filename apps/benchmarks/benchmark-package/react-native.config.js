/**
 * What apps link of this package, through autolinking.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk_benchmark_package',
        packageHeader: 'benchmark-package/BenchmarkPackage.h',
        packageFactory: 'benchmarkpackage::createBenchmarkPackage',
      },
    },
  },
};
