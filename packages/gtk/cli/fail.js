/**
 * How the CLI's commands stop.
 */

'use strict';

/**
 * Stops the command, saying why. React Native's CLI prints what a command
 * throws, and its stack if it has one, which wouldn't help here.
 *
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  const error = new Error(message);
  error.stack = '';
  throw error;
}

module.exports = {fail};
