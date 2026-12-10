/**
 * A session: the automation tool serving its protocol on a Unix socket, with an app it
 * runs, which `drive-gtk`'s commands, each a process of its own, connect to
 * one after the other, on a desktop of its own. Each session has a directory
 * of its own, by its name, with its socket, its log and what it saves.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {Automation} from './client.ts';

/** The directory of the sessions, each in a directory named after it. */
export function sessionsDir(): string {
  return path.join(process.env.XDG_RUNTIME_DIR ?? os.tmpdir(), 'rngtk-automation/sessions');
}

/**
 * The session of the project in `root`, which its commands drive unless they
 * name another, so that agents developing different apps, or the same app in
 * different worktrees, each drive their own: its directory's name, short
 * enough for the socket's path, and its path's hash.
 */
export function projectSession(root: string): string {
  const real = fs.realpathSync(root);
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 8);
  return `${path
    .basename(real)
    .replace(/[^\w.-]/g, '_')
    .slice(0, 32)}-${hash}`;
}

/** The directory of the session `name`, with its socket and what it saves. */
export function sessionDir(name: string): string {
  return path.join(sessionsDir(), name);
}

/**
 * The directory of the session `name`'s recordings, which a session's
 * sandbox shares, as its own directory: their frames take more room than
 * the runtime directory has, which is in memory.
 */
export function recordingsDir(name: string): string {
  const cache = process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache');
  return path.join(cache, 'rngtk-automation/sessions', name);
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
      const connection = await Automation.connect(socketPath(sessionDir(name))).catch(() => null);
      connection?.close();
      return connection != null;
    }),
  );
  return names.filter((_, index) => running[index]);
}
