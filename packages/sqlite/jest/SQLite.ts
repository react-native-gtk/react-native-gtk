/// <reference types="node" />

import {DatabaseSync} from 'node:sqlite';

import {databases} from '../src/databases';
import type {Spec} from '../src/NativeSQLite';

// The native module, on Node's SQLite, with databases in memory: the app's
// files, by name, which closing keeps, as the files would, and each test
// starts without. It binds as the native module does, but Node's SQLite gives
// null for a parameter that has no value, and runs the first of several
// statements, where the native module throws.

type Value = null | number | string | Uint8Array;

let files = new Map<string, DatabaseSync>();
let open = new Map<number, {name: string; db: DatabaseSync}>();
let nextDatabase = 1;

function check(name: string) {
  if (name === '' || name === '.' || name === '..' || name.includes('/') || name.includes('\0')) {
    throw new Error(
      `Not a database's name: "${name}". Name one such as "app.db", which is in the app's ` +
        'data directory, or ":memory:"',
    );
  }
}

function databaseOf(database: number): DatabaseSync {
  const found = open.get(database);
  if (found == null) {
    throw new Error('The database is closed');
  }
  return found.db;
}

function bindable(value: unknown, parameter: string): Value {
  if (value === null || typeof value === 'number' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value.slice(0));
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(
      value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength),
    );
  }
  throw new Error(
    `Can't bind ${parameter}: SQLite takes null, a boolean, a number, a string or a Uint8Array`,
  );
}

// The parameters, as Node's SQLite takes them: those by name, then those by
// position.
function bound(params: Object): [Record<string, Value>, ...Value[]] {
  if (Array.isArray(params)) {
    return [{}, ...params.map((value, index) => bindable(value, `parameter ${index + 1}`))];
  }
  return [
    Object.fromEntries(
      Object.entries(params).map(([name, value]) => [name, bindable(value, `parameter ${name}`)]),
    ),
  ];
}

const totalChanges = (db: DatabaseSync) =>
  Number(Object.values(db.prepare('SELECT total_changes()').get() ?? {})[0]);

function query(
  database: number,
  sql: string,
  params: Object,
  firstOnly: boolean,
  readOnly = false,
): Object {
  const db = databaseOf(database);
  const [named, ...values] = bound(params);
  const statement = db.prepare(sql);
  statement.setReturnArrays(true);
  const columns = statement.columns().map(column => column.name);
  const before = totalChanges(db);
  if (readOnly) {
    db.exec('SAVEPOINT read_only');
  }
  let rows: Value[][];
  try {
    if (columns.length === 0) {
      statement.run(named, ...values);
      rows = [];
    } else if (firstOnly) {
      const row = statement.get(named, ...values) as unknown as Value[] | undefined;
      rows = row == null ? [] : [row];
    } else {
      rows = statement.all(named, ...values) as unknown as Value[][];
    }
  } finally {
    if (readOnly) {
      if (totalChanges(db) !== before) {
        db.exec('ROLLBACK TO read_only; RELEASE read_only');
        // eslint-disable-next-line no-unsafe-finally
        throw new Error(
          'A transaction is open on the database: run statements that write on its tx',
        );
      }
      db.exec('RELEASE read_only');
    }
  }
  const [lastInsertRowId] = Object.values(
    db.prepare('SELECT last_insert_rowid()').get() ?? {},
  ) as number[];
  return {columns, rows, changes: totalChanges(db) - before, lastInsertRowId};
}

const settled = <T>(work: () => T): Promise<T> => {
  try {
    return Promise.resolve(work());
  } catch (error) {
    return Promise.reject(error);
  }
};

const SQLite: Spec = {
  open(name) {
    let db: DatabaseSync;
    if (name === ':memory:') {
      db = new DatabaseSync(':memory:');
    } else {
      check(name);
      db = files.get(name) ?? new DatabaseSync(':memory:');
      files.set(name, db);
    }
    const database = nextDatabase++;
    open.set(database, {name, db});
    return database;
  },
  close(database) {
    const found = open.get(database);
    open.delete(database);
    if (found?.name === ':memory:') {
      found.db.close();
    }
  },
  remove(name) {
    if (name === ':memory:') {
      throw new Error('A database in memory has no file to delete');
    }
    check(name);
    if ([...open.values()].some(found => found.name === name)) {
      throw new Error(`Close ${name} before deleting it`);
    }
    files.get(name)?.close();
    files.delete(name);
  },
  exec: (database, sql) => settled(() => databaseOf(database).exec(sql)),
  execSync: (database, sql) => databaseOf(database).exec(sql),
  query: (database, sql, params, firstOnly) =>
    settled(() => query(database, sql, params, firstOnly)),
  querySync: query,
} as Spec;

export default SQLite;

// Forgets the databases, and the app's, as each test starts.
export function reset() {
  databases.clear();
  for (const {db} of open.values()) {
    if (db.isOpen) {
      db.close();
    }
  }
  for (const db of files.values()) {
    if (db.isOpen) {
      db.close();
    }
  }
  files = new Map();
  open = new Map();
}
