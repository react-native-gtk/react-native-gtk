import {type Database, openDatabaseSync} from './Database';

// The store's database, in the app's data directory, apart from the app's own,
// so their transactions never meet.
const NAME = 'kv-store.db';

// The database the store last made its table in.
let made: Database | null = null;

function database(): Database {
  const db = openDatabaseSync(NAME);
  if (db !== made) {
    db.execSync('CREATE TABLE IF NOT EXISTS storage (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    made = db;
  }
  return db;
}

function check(key: string) {
  if (typeof key !== 'string') {
    throw new TypeError(`A key is a string, not ${typeof key}`);
  }
}

function checkValue(value: string) {
  if (typeof value !== 'string') {
    throw new TypeError(
      `A value is a string, not ${typeof value}: store others as JSON (JSON.stringify)`,
    );
  }
}

const SET = 'INSERT OR REPLACE INTO storage (key, value) VALUES (?, ?)';
const GET = 'SELECT value FROM storage WHERE key = ?';
const REMOVE = 'DELETE FROM storage WHERE key = ?';
const KEYS = 'SELECT key FROM storage ORDER BY key';
const CLEAR = 'DELETE FROM storage';

/**
 * A store of strings by key, which the app keeps between runs, for small
 * values, such as its settings or the page it last showed. Each method has an
 * asynchronous form, and a synchronous one, which blocks the app while it
 * runs, so the app's first screen can show what the store has.
 *
 * It's a table in a SQLite database of its own, `kv-store.db`, in the app's
 * data directory. Store other values as JSON.
 *
 * @example
 * ```tsx
 * import {Storage} from '@react-native-gtk/sqlite/kv-store';
 *
 * const theme = Storage.getItemSync('theme') ?? 'system';
 * await Storage.setItem('theme', 'dark');
 * ```
 */
export const Storage = {
  /**
   * The value of the key.
   *
   * @returns The value, or `null` if the store has none.
   */
  async getItem(key: string): Promise<string | null> {
    check(key);
    return (await database().get<{value: string}>(GET, [key]))?.value ?? null;
  },
  /** Gives the key the value, in place of the one it had. */
  async setItem(key: string, value: string): Promise<void> {
    check(key);
    checkValue(value);
    await database().run(SET, [key, value]);
  },
  /** Removes the key, and its value. */
  async removeItem(key: string): Promise<void> {
    check(key);
    await database().run(REMOVE, [key]);
  },
  /** The keys the store has, sorted. */
  async getAllKeys(): Promise<string[]> {
    return (await database().values(KEYS)).map(([key]) => key as string);
  },
  /** Removes every key. */
  async clear(): Promise<void> {
    await database().run(CLEAR);
  },
  /** The value of the key, as {@link Storage.getItem} gives it, blocking the app. */
  getItemSync(key: string): string | null {
    check(key);
    return database().getSync<{value: string}>(GET, [key])?.value ?? null;
  },
  /** Gives the key the value, as {@link Storage.setItem} does, blocking the app. */
  setItemSync(key: string, value: string): void {
    check(key);
    checkValue(value);
    database().runSync(SET, [key, value]);
  },
  /** Removes the key, as {@link Storage.removeItem} does, blocking the app. */
  removeItemSync(key: string): void {
    check(key);
    database().runSync(REMOVE, [key]);
  },
  /** The keys, as {@link Storage.getAllKeys} gives them, blocking the app. */
  getAllKeysSync(): string[] {
    return database()
      .valuesSync(KEYS)
      .map(([key]) => key as string);
  },
  /** Removes every key, as {@link Storage.clear} does, blocking the app. */
  clearSync(): void {
    database().runSync(CLEAR);
  },
};
