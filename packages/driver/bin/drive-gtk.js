#!/usr/bin/env node
/**
 * `drive-gtk`: runs an app on a headless desktop of its own and drives it, a
 * command at a time (src/cli.js). Here, as the repository runs it, `start`
 * takes the app's executable, and the repository's build's Weston module,
 * unless --input-module says another.
 */

'use strict';

const {run} = require('../src/cli');

run(process.argv.slice(2)).catch((/** @type {Error} */ error) => {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
});
