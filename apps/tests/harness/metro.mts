// Metro, which the development scenarios run from.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {fail} from './process.mts';

// The tests app, which Metro serves.
const APP_DIR = path.resolve(import.meta.dirname, '..');
// Where Metro serves development scenarios, apart from the default port.
export const METRO_PORT = 48081;
const METRO_TIMEOUT_MS = 120_000;

// Sends Metro's `method`, such as reload or devMenu, to the apps connected to
// it, as its terminal does. Resolves once sent.
export function sendMetroMessage(method: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://localhost:${METRO_PORT}/message`);
    socket.onopen = () => {
      socket.send(JSON.stringify({version: 2, method}));
      socket.close();
      resolve();
    };
    socket.onerror = () => reject(new Error(`could not send Metro's ${method}`));
  });
}

// Starts Metro for the development scenarios, and waits until it serves
// the bundle, which it builds once. What Metro prints, such as a request it
// failed, goes to `logFile`.
export async function startMetro(logFile: string): Promise<childProcess.ChildProcess> {
  const log = fs.openSync(logFile, 'w');
  const metro = childProcess.spawn(
    'pnpm',
    ['exec', 'react-native', 'start', '--port', String(METRO_PORT), '--no-interactive'],
    {cwd: APP_DIR, stdio: ['ignore', log, log], detached: true},
  );
  fs.closeSync(log);
  // pnpm runs Metro in a process of its own, which goes with the group.
  const kill = metro.kill.bind(metro);
  metro.kill = () => {
    if (metro.pid != null) {
      process.kill(-metro.pid, 'SIGTERM');
    }
    return kill();
  };
  const bundleUrl =
    `http://localhost:${METRO_PORT}/index.bundle` + '?platform=gtk&dev=true&minify=false';
  const deadline = Date.now() + METRO_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(bundleUrl);
      if (response.ok) {
        await response.arrayBuffer();
        return metro;
      }
    } catch {
      // Not listening yet.
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  metro.kill();
  fail(`Metro did not serve the bundle on port ${METRO_PORT}`);
}
