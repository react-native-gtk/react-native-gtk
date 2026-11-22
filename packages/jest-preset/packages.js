/**
 * Whether the app has the package.
 */

'use strict';

module.exports = function installed(name) {
  try {
    require.resolve(`${name}/package.json`);
    return true;
  } catch {
    return false;
  }
};
