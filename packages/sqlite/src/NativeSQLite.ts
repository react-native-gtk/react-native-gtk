import {type TurboModule, TurboModuleRegistry} from 'react-native';

// SQLite's databases, each open one by a number of its own. A database is a
// name, such as "app.db", in the app's data directory, or ":memory:".
//
// The parameters a query binds are an array, for `?`, or an object, for
// `:name`, `$name` and `@name`, by the name without its prefix: null, a
// boolean (1 or 0), a number, a string, or a Uint8Array or ArrayBuffer.
//
// What a query gives is {columns: string[], rows: unknown[][], changes:
// number, lastInsertRowId: number}: its columns' names, and its rows, each
// value null, a number, a string or a Uint8Array, as many changes as it made,
// and the row ID it last inserted.
//
// The synchronous methods block the JavaScript thread, and wait for the
// database's asynchronous work that is running; the others run on a thread
// of their own. A database's work runs one statement at a time.
export interface Spec extends TurboModule {
  // Opens, or makes, the database. Throws if it can't.
  open(name: string): number;
  // Closes the database, once what it runs has finished.
  close(database: number): void;
  // Deletes the database, which must not be open.
  remove(name: string): void;
  // Runs the statements, as many as the SQL has, with no parameters.
  exec(database: number, sql: string): Promise<void>;
  execSync(database: number, sql: string): void;
  // Runs one statement, with the parameters, for its first row only if
  // `firstOnly`, and throws if it writes and `readOnly`.
  query(database: number, sql: string, params: Object, firstOnly: boolean): Promise<Object>;
  querySync(
    database: number,
    sql: string,
    params: Object,
    firstOnly: boolean,
    readOnly: boolean,
  ): Object;
}

export default TurboModuleRegistry.getEnforcing<Spec>('SQLite');
