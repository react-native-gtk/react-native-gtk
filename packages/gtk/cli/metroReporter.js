/**
 * Metro's reporter while `run-gtk` shows its dev screen (devScreen.js), which
 * loads it in Metro's process: one line of JSON on standard output for each
 * thing the dev screen says, rather than Metro's own terminal output.
 */

'use strict';

class MetroReporter {
  /** @param {any} event */
  update(event) {
    switch (event.type) {
      case 'bundle_build_started':
        send({type: 'bundleStarted'});
        break;
      case 'bundle_transform_progressed':
        send({
          type: 'bundleProgressed',
          done: event.transformedFileCount,
          total: event.totalFileCount,
        });
        break;
      case 'bundle_build_done':
        send({type: 'bundleDone'});
        break;
      case 'bundle_build_failed':
        send({type: 'bundleFailed'});
        break;
      case 'bundling_error':
        send({type: 'error', message: event.error?.message ?? 'Bundling failed'});
        break;
      case 'initialize_failed':
        send({type: 'error', message: event.error?.message ?? "Metro didn't start"});
        break;
      case 'hmr_client_error':
        send({type: 'error', message: event.error?.message ?? 'Fast Refresh failed'});
        break;
    }
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

module.exports = MetroReporter;
