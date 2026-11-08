#!/usr/bin/env node
/**
 * `drive-gtk`: runs an app on a headless desktop of its own and drives it, a
 * command at a time (cli.ts). Here, as the repository runs it, `start` takes
 * the app's executable, and the repository's build's Weston module, unless
 * --input-module says another.
 */

import {run} from '../cli.ts';

run(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
