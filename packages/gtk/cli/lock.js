/**
 * Runs a command that builds the app, which can take many minutes, one at a
 * time, as run-gtk, drive-gtk and build-gtk may each build it at once.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('./fail');

// What flock exits with if another build holds the lock.
const LOCKED = 75;
// How long to wait for the lock. A build that has finished holds it a moment
// longer, about a second, through what it leaves stopping in the background.
const LOCK_WAIT_SECONDS = 10;
// What a shell exits with after SIGINT.
const INTERRUPTED = 130;
const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/**
 * Runs `command` while it holds the lock `lock`, a file: whether it succeeded.
 *
 * The kernel's lock on the file goes with the last process of the build, so it
 * outlives this command if this is killed outright, and never needs clearing.
 * --no-fork makes flock replace itself with the command: otherwise it takes
 * the signals below itself, and the build carries on.
 *
 * Stopping this command stops the build, with SIGINT, the signal Flatpak's
 * commands pass on.
 *
 * @param {string} lock
 * @param {string[]} command
 * @param {string} cwd
 * @param {string[]} [host] What runs flock where the command runs, such as
 *   `flatpak-spawn --host` inside a container, for Flatpak on the system.
 * @returns {Promise<boolean>}
 */
async function runLocked(lock, command, cwd, host = []) {
  fs.mkdirSync(path.dirname(lock), {recursive: true});
  /** @type {string[]} */
  const locked = [
    ...host,
    'flock',
    `--timeout=${LOCK_WAIT_SECONDS}`,
    '--no-fork',
    `--conflict-exit-code=${LOCKED}`,
    lock,
    ...command,
  ];
  const builder = childProcess.spawn(locked[0], locked.slice(1), {
    cwd,
    stdio: 'inherit',
  });
  let stopped = false;
  const stop = () => {
    stopped = true;
    builder.kill('SIGINT');
  };
  STOP_SIGNALS.forEach(signal => process.on(signal, stop));
  const status = await new Promise(resolve => {
    builder.once('error', () => resolve(null));
    builder.once('close', resolve);
  });
  STOP_SIGNALS.forEach(signal => process.off(signal, stop));
  if (stopped) {
    process.exit(INTERRUPTED);
  }
  if (status === LOCKED) {
    fail('Another build of this app is running: wait for it to finish, or stop it.');
  }
  return status === 0;
}

module.exports = {runLocked};
