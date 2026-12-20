import {databases} from './databases';
import NativeSQLite from './NativeSQLite';

/**
 * A value as SQLite gives it: `null`, a number, for an `INTEGER` or a `REAL`,
 * a string, for `TEXT`, or a `Uint8Array`, for a `BLOB`. An integer beyond
 * `Number.MAX_SAFE_INTEGER` loses precision.
 */
export type SQLiteValue = null | number | string | Uint8Array;

/**
 * A value a statement binds: what {@link SQLiteValue} has, a boolean, which
 * SQLite stores as `1` or `0`, or an `ArrayBuffer`, which it stores as a
 * `BLOB`. `undefined` is none: give `null`.
 */
export type SQLiteBindValue = SQLiteValue | boolean | ArrayBuffer;

/**
 * The values a statement binds: an array, for its `?` parameters, in order,
 * or an object, for its `:name`, `$name` or `@name` parameters, by the name
 * without its prefix.
 *
 * @example
 * ```tsx
 * await db.run('INSERT INTO notes (text, done) VALUES (?, ?)', ['Milk', false]);
 * await db.get('SELECT * FROM notes WHERE id = :id', {id: 1});
 * ```
 */
export type SQLiteParams = readonly SQLiteBindValue[] | Readonly<Record<string, SQLiteBindValue>>;

/** A row, by its columns' names. */
export type SQLiteRow = Record<string, SQLiteValue>;

/** What a statement that writes did, which `run` gives. */
export type SQLiteRunResult = {
  /** How many rows it inserted, updated or deleted: `0` for one that reads only. */
  changes: number;
  /** The row ID of the row the database last inserted. */
  lastInsertRowId: number;
};

/**
 * A database, which {@link openDatabaseSync} opens: its statements, each with
 * an asynchronous method, which runs on a thread of its own, and a
 * synchronous one, which blocks the app while it runs.
 *
 * A database runs its asynchronous statements one at a time, in the order
 * they're called. A synchronous one runs right away, after the one that runs,
 * if any, but before those yet to run, so it doesn't see what they write.
 * Keep the synchronous methods for what the app needs before it shows its
 * window, such as a few rows its first screen shows.
 *
 * While a transaction runs, a synchronous statement that reads runs in it,
 * and sees what it has written so far, and one that writes throws, as it would
 * be undone with the transaction.
 *
 * @example
 * ```tsx
 * const db = openDatabaseSync('app.db');
 * await db.migrate([
 *   'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)',
 * ]);
 * const {lastInsertRowId} = await db.run('INSERT INTO notes (text) VALUES (?)', ['Milk']);
 * const notes = await db.all<{id: number; text: string}>('SELECT * FROM notes');
 * ```
 */
export interface Database {
  /** Its name, as {@link openDatabaseSync} took it. */
  readonly name: string;
  /**
   * Runs the statements the SQL has, as many as it has, such as a script
   * that makes the database's tables. It binds no parameters.
   */
  exec(sql: string): Promise<void>;
  /** Runs the statement, which writes, with its parameters. */
  run(sql: string, params?: SQLiteParams): Promise<SQLiteRunResult>;
  /**
   * Runs the query, with its parameters.
   *
   * @returns Its first row, or `null` if it has none.
   */
  get<T = SQLiteRow>(sql: string, params?: SQLiteParams): Promise<T | null>;
  /**
   * Runs the query, with its parameters.
   *
   * @returns Its rows.
   */
  all<T = SQLiteRow>(sql: string, params?: SQLiteParams): Promise<T[]>;
  /**
   * Runs the query, with its parameters.
   *
   * @returns Its rows, each an array of its values, in its columns' order.
   */
  values(sql: string, params?: SQLiteParams): Promise<SQLiteValue[][]>;
  /** Runs the statements, as `exec` does, blocking the app. */
  execSync(sql: string): void;
  /** Runs the statement, as `run` does, blocking the app. */
  runSync(sql: string, params?: SQLiteParams): SQLiteRunResult;
  /** Runs the query, as `get` does, blocking the app. */
  getSync<T = SQLiteRow>(sql: string, params?: SQLiteParams): T | null;
  /** Runs the query, as `all` does, blocking the app. */
  allSync<T = SQLiteRow>(sql: string, params?: SQLiteParams): T[];
  /** Runs the query, as `values` does, blocking the app. */
  valuesSync(sql: string, params?: SQLiteParams): SQLiteValue[][];
  /**
   * Runs `fn` in a transaction: what it writes is kept only if it all
   * succeeds. If `fn` throws, or a statement fails, what it wrote is undone,
   * and the promise rejects.
   *
   * `fn` runs its statements on the `tx` it's given. The database's other
   * statements wait until the transaction ends, so none of them runs in it.
   * A statement `fn` runs on the database itself, rather than on `tx`, would
   * wait for the transaction, which waits for `fn`: it never runs.
   *
   * @returns What `fn` returns.
   *
   * @example
   * ```tsx
   * await db.transaction(async tx => {
   *   await tx.run('UPDATE accounts SET balance = balance - ? WHERE id = ?', [10, from]);
   *   await tx.run('UPDATE accounts SET balance = balance + ? WHERE id = ?', [10, to]);
   * });
   * ```
   */
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>;
  /**
   * Runs `fn`, which runs the database's synchronous statements, in a
   * transaction, as `transaction` does, blocking the app. An asynchronous
   * statement `fn` starts rejects, as it would run after the transaction.
   *
   * @returns What `fn` returns.
   */
  transactionSync<T>(fn: () => T): T;
  /**
   * Brings the database's tables up to date: runs the migrations it hasn't
   * run, in order, each in a transaction of its own, as
   * `exec` does. The database keeps how many it has run, in
   * its `user_version`. A migration is never run again, so change the
   * database with a new one, added at the end, rather than changing one that
   * has run.
   *
   * Rejects if a migration fails, with the database as the migrations before
   * it left it, or if the database has run more migrations than there are,
   * as an older version of the app would find it.
   *
   * @param migrations Each a script of SQL statements.
   *
   * @example
   * ```tsx
   * await db.migrate([
   *   'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)',
   *   'ALTER TABLE notes ADD COLUMN done INTEGER NOT NULL DEFAULT 0',
   * ]);
   * ```
   */
  migrate(migrations: readonly string[]): Promise<void>;
  /** Runs the migrations, as `migrate` does, blocking the app. */
  migrateSync(migrations: readonly string[]): void;
  /**
   * Closes the database, once the statements started before have run. A
   * statement started after fails, and {@link openDatabaseSync} opens the
   * database anew.
   */
  close(): Promise<void>;
}

/**
 * The statements of a transaction, which `transaction` gives
 * its function. They run one at a time, in order, and only until the
 * transaction ends.
 */
export type Transaction = Pick<Database, 'exec' | 'run' | 'get' | 'all' | 'values'>;

// What the native module's queries give.
type Result = SQLiteRunResult & {columns: string[]; rows: SQLiteValue[][]};

const ignore = () => {};

// Runs work one at a time, each once the work before it has settled.
class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(work: () => T | Promise<T>): Promise<T> {
    const result = this.tail.then(work);
    this.tail = result.then(ignore, ignore);
    return result;
  }
}

function rowOf<T>({columns}: Result, values: SQLiteValue[]): T {
  const row: SQLiteRow = {};
  for (let index = 0; index < columns.length; index++) {
    row[columns[index]] = values[index];
  }
  return row as T;
}

const runResultOf = ({changes, lastInsertRowId}: Result): SQLiteRunResult => ({
  changes,
  lastInsertRowId,
});

// The asynchronous statements, for a database's number, which `schedule`
// runs as they're called.
function queriesOn(schedule: <T>(work: (handle: number) => Promise<T>) => Promise<T>): Transaction {
  const query = (sql: string, params: SQLiteParams = [], firstOnly = false) =>
    schedule(handle => NativeSQLite.query(handle, sql, params, firstOnly) as Promise<Result>);
  return {
    exec: sql => schedule(handle => NativeSQLite.exec(handle, sql)),
    run: async (sql, params) => runResultOf(await query(sql, params)),
    get: async <T>(sql: string, params?: SQLiteParams) => {
      const result = await query(sql, params, true);
      return result.rows.length > 0 ? rowOf<T>(result, result.rows[0]) : null;
    },
    all: async <T>(sql: string, params?: SQLiteParams) => {
      const result = await query(sql, params);
      return result.rows.map(values => rowOf<T>(result, values));
    },
    values: async (sql, params) => (await query(sql, params)).rows,
  };
}

const BEGIN = 'BEGIN IMMEDIATE';

const WRITE_IN_TRANSACTION =
  'A transaction is open on the database: run statements that write on its tx';

// Undoes the transaction, if SQLite hasn't, as it does after some errors.
const rollback = (exec: (sql: string) => unknown) =>
  Promise.resolve()
    .then(() => exec('ROLLBACK'))
    .catch(ignore);

class DatabaseImpl implements Database {
  readonly name: string;
  private handle: number | null;
  private readonly queue = new SerialQueue();
  // Whether an asynchronous, or a synchronous, transaction is open.
  private inTransaction = false;
  private inTransactionSync = false;
  // Once `close` is called: the native close, which runs after the statements
  // started before.
  private closing: Promise<void> | null = null;
  private readonly queries: Transaction;

  constructor(name: string, handle: number) {
    this.name = name;
    this.handle = handle;
    this.queries = queriesOn(work => this.queue.run(() => work(this.openHandle())));
  }

  exec(sql: string) {
    return this.refusal() ?? this.queries.exec(sql);
  }
  run(sql: string, params?: SQLiteParams) {
    return this.refusal() ?? this.queries.run(sql, params);
  }
  get<T = SQLiteRow>(sql: string, params?: SQLiteParams) {
    return this.refusal() ?? this.queries.get<T>(sql, params);
  }
  all<T = SQLiteRow>(sql: string, params?: SQLiteParams) {
    return this.refusal() ?? this.queries.all<T>(sql, params);
  }
  values(sql: string, params?: SQLiteParams) {
    return this.refusal() ?? this.queries.values(sql, params);
  }

  execSync(sql: string) {
    NativeSQLite.execSync(this.syncHandle(), sql);
  }
  runSync(sql: string, params?: SQLiteParams) {
    return runResultOf(this.querySync(sql, params, false));
  }
  getSync<T = SQLiteRow>(sql: string, params?: SQLiteParams) {
    const result = this.querySync(sql, params, true);
    return result.rows.length > 0 ? rowOf<T>(result, result.rows[0]) : null;
  }
  allSync<T = SQLiteRow>(sql: string, params?: SQLiteParams) {
    const result = this.querySync(sql, params, false);
    return result.rows.map(values => rowOf<T>(result, values));
  }
  valuesSync(sql: string, params?: SQLiteParams) {
    return this.querySync(sql, params, false).rows;
  }

  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.refusal() ?? this.queue.run(() => this.runTransaction(fn));
  }

  transactionSync<T>(fn: () => T): T {
    const handle = this.syncHandle();
    if (this.inTransactionSync) {
      throw new Error('A transaction is open: transactions don’t nest');
    }
    NativeSQLite.execSync(handle, BEGIN);
    this.inTransactionSync = true;
    try {
      const result = fn();
      if (result instanceof Promise) {
        throw new TypeError(
          'transactionSync’s function returned a promise: run asynchronous statements with transaction',
        );
      }
      NativeSQLite.execSync(handle, 'COMMIT');
      return result;
    } catch (error) {
      try {
        NativeSQLite.execSync(handle, 'ROLLBACK');
      } catch {}
      throw error;
    } finally {
      this.inTransactionSync = false;
    }
  }

  migrate(migrations: readonly string[]): Promise<void> {
    return (
      this.refusal() ??
      this.queue.run(async () => {
        const handle = this.openHandle();
        const version = this.versionOf(
          (await NativeSQLite.query(handle, 'PRAGMA user_version', [], true)) as Result,
          migrations,
        );
        for (let index = version; index < migrations.length; index++) {
          await this.runTransaction(async tx => {
            await tx.exec(migrations[index]);
            await tx.exec(`PRAGMA user_version = ${index + 1}`);
          }).catch(error => {
            throw migrationError(index, error);
          });
        }
      })
    );
  }

  migrateSync(migrations: readonly string[]) {
    const version = this.versionOf(this.querySync('PRAGMA user_version', [], true), migrations);
    for (let index = version; index < migrations.length; index++) {
      try {
        this.transactionSync(() => {
          this.execSync(migrations[index]);
          this.execSync(`PRAGMA user_version = ${index + 1}`);
        });
      } catch (error) {
        throw migrationError(index, error);
      }
    }
  }

  close(): Promise<void> {
    if (this.closing == null) {
      if (databases.get(this.name) === this) {
        databases.delete(this.name);
      }
      this.closing = this.queue.run(() => {
        NativeSQLite.close(this.openHandle());
        this.handle = null;
      });
    }
    return this.closing;
  }

  // Runs `fn` in a transaction, on statements of its own, from the
  // database's queue.
  private async runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    const handle = this.openHandle();
    const queue = new SerialQueue();
    let open = true;
    const tx = queriesOn(work =>
      queue.run(() => {
        if (!open) {
          throw new Error('The transaction has ended: run statements on the database');
        }
        return work(handle);
      }),
    );
    // Ends it once the statements `fn` started, and didn't wait for, have
    // run, and before any started after.
    const end = (work: () => Promise<unknown>) =>
      queue.run(() => {
        open = false;
        return work();
      });
    this.inTransaction = true;
    try {
      await NativeSQLite.exec(handle, BEGIN);
      try {
        const result = await fn(tx);
        await end(() => NativeSQLite.exec(handle, 'COMMIT'));
        return result;
      } catch (error) {
        await end(() => rollback(sql => NativeSQLite.exec(handle, sql)));
        throw error;
      }
    } finally {
      open = false;
      this.inTransaction = false;
    }
  }

  // How many migrations the database has run, which there must be no more
  // than.
  private versionOf(result: Result, migrations: readonly string[]): number {
    const version = Number(result.rows[0]?.[0] ?? 0);
    if (version > migrations.length) {
      throw new Error(
        `${this.name} has run ${version} migrations, and the app has ${migrations.length}: ` +
          'a newer version of the app made it',
      );
    }
    return version;
  }

  // Reads only while an asynchronous transaction is open, as it runs in it.
  private querySync(sql: string, params: SQLiteParams = [], firstOnly: boolean): Result {
    return NativeSQLite.querySync(
      this.liveHandle(),
      sql,
      params,
      firstOnly,
      this.inTransaction,
    ) as Result;
  }

  // The handle, for statements that run now, which `close` hasn't closed.
  private openHandle(): number {
    if (this.handle == null) {
      throw new Error(`${this.name} is closed`);
    }
    return this.handle;
  }

  // The handle, for a synchronous statement, which `close` has yet to be
  // called for.
  private liveHandle(): number {
    if (this.closing != null) {
      throw new Error(`${this.name} is closed`);
    }
    return this.openHandle();
  }

  // The handle, for synchronous statements that may write, which can't run
  // while an asynchronous transaction is open: they would run in it, and be
  // undone with it.
  private syncHandle(): number {
    if (this.inTransaction) {
      throw new Error(WRITE_IN_TRANSACTION);
    }
    return this.liveHandle();
  }

  // Why an asynchronous statement can't start, as a rejection: the database
  // is closing, or a synchronous transaction is open, which the statement
  // would run after.
  private refusal(): Promise<never> | undefined {
    if (this.closing != null) {
      return Promise.reject(new Error(`${this.name} is closed`));
    }
    if (this.inTransactionSync) {
      return Promise.reject(
        new Error(
          'An asynchronous statement in transactionSync would run after the transaction: run the synchronous one',
        ),
      );
    }
    return undefined;
  }
}

function migrationError(index: number, error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  return new Error(`Migration ${index + 1} failed: ${message}`);
}

/**
 * Opens the database the name names, in the app's data directory, and makes
 * it if it's missing, or one in memory, which the app loses as it ends, for
 * `':memory:'`. It opens with write-ahead logging, and with SQLite's other
 * defaults, so foreign keys are off: `PRAGMA foreign_keys = ON` turns them on.
 *
 * Opening is quick, so it's synchronous. The same name gives the same
 * `Database` while it's open, so the app can open it wherever it needs it.
 *
 * @param name A file's name, such as `'app.db'`, without a directory, or
 *   `':memory:'`.
 */
export function openDatabaseSync(name: string): Database {
  let database = databases.get(name);
  if (database == null) {
    database = new DatabaseImpl(name, NativeSQLite.open(name));
    databases.set(name, database);
  }
  return database;
}

/**
 * Deletes the database the name names, from the app's data directory, once
 * it has closed it, if it's open.
 */
export async function deleteDatabase(name: string): Promise<void> {
  await databases.get(name)?.close();
  NativeSQLite.remove(name);
}
