/**
 * A session: the driver serving its protocol on a Unix socket, with an app it
 * runs, which `drive-gtk`'s commands, each a process of its own, connect to
 * one after the other. Each session has a directory of its own, by its name,
 * with its socket, its log and what it saves.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {Driver} from './client.ts';

/** The session's name unless a command says another. */
export const DEFAULT_SESSION = 'default';

/** The directory of the sessions, each in a directory named after it. */
export function sessionsDir(): string {
  return path.join(process.env.XDG_RUNTIME_DIR ?? os.tmpdir(), 'rngtk-driver');
}

/** The directory of the session `name`, with its socket and what it saves. */
export function sessionDir(name: string = DEFAULT_SESSION): string {
  return path.join(sessionsDir(), name);
}

/** The socket the session in `dir` serves on. */
export function socketPath(dir: string): string {
  return path.join(dir, 'session.socket');
}

/** The names of the sessions that run. */
export async function runningSessions(): Promise<string[]> {
  let names: string[];
  try {
    names = fs.readdirSync(sessionsDir());
  } catch {
    return [];
  }
  const running = await Promise.all(
    names.map(async name => {
      const connection = await Driver.connect(socketPath(sessionDir(name))).catch(() => null);
      connection?.close();
      return connection != null;
    }),
  );
  return names.filter((_, index) => running[index]);
}
