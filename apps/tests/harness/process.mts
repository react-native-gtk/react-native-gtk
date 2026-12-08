// Runs the commands the tests need, and ends the run when one fails.

import childProcess from 'node:child_process';

// An interrupted run exits, so the automation tool kills the apps it runs.
process.on('SIGINT', () => process.exit(130));

export function run(command: string, args: string[], options: childProcess.SpawnSyncOptions) {
  const result = childProcess.spawnSync(command, args, options);
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed`);
  }
}

export function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}
