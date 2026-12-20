---
title: Storage
description: Keep data between runs, small values in a key-value store and the rest in SQLite.
---

`@react-native-gtk/sqlite` keeps what the app needs between runs: small values, such as its
settings or the page it last showed, in a key-value store, and the rest, such as notes or a
message history, in SQLite databases. Both are in the app's own data directory.

```sh
npm install @react-native-gtk/sqlite
```

## Settings

[`Storage`](/api/kv-store/) keeps strings by key. Its synchronous methods block the app while they
run, so its first screen can already show what's saved:

```tsx
import {Storage} from '@react-native-gtk/sqlite/kv-store';

function Settings() {
  const [theme, setTheme] = useState(() => Storage.getItemSync('theme') ?? 'system');
  const choose = (value: string) => {
    setTheme(value);
    Storage.setItem('theme', value);
  };
  // …
}
```

Store other values as JSON, with `JSON.stringify` and `JSON.parse`. The store is a table in a
database of its own, `kv-store.db`, so it never gets in the way of the app's.

## Databases

```tsx
import {openDatabaseSync} from '@react-native-gtk/sqlite';

const db = openDatabaseSync('app.db');

await db.migrate([
  'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)',
]);

const {lastInsertRowId} = await db.run('INSERT INTO notes (text) VALUES (?)', ['Milk']);
await db.run('UPDATE notes SET done = :done WHERE id = :id', {done: true, id: lastInsertRowId});
const notes = await db.all<{id: number; text: string; done: number}>('SELECT * FROM notes');
const first = await db.get<{text: string}>('SELECT text FROM notes WHERE id = ?', [1]);
```

`run` runs a statement that writes, `get` gives a query's first row, or `null`, `all` its rows and
`values` its rows as arrays. `exec` runs a script of statements, without parameters. Parameters are
an array, for `?`, or an object, for `:name`, `$name` and `@name`, by the name without its prefix.
Never build SQL out of values: a parameter can't change what the statement does.

SQLite's `INTEGER` and `REAL` are numbers, `TEXT` strings and `BLOB` `Uint8Array`s. A boolean is
stored as `1` or `0`, and comes back as a number. An integer beyond `Number.MAX_SAFE_INTEGER` loses
precision, so keep large IDs as text.

The same name gives the same database while it's open, so open it where you need it, or once in a
module of its own. Foreign keys are off, as SQLite leaves them: run `PRAGMA foreign_keys = ON` after
opening it to have SQLite check them.

### Synchronous or not

Each method runs on a thread of its own, and gives a promise. A database runs them one at a time,
in the order the app called them. Each also has a synchronous form, `runSync`, `getSync`, `allSync`
and the others, which blocks the app while it runs: keep them for what the app needs before it
shows its first screen. A synchronous statement doesn't wait for the asynchronous ones the app
started but that haven't run yet, so it doesn't see what they write.

### Transactions

A transaction keeps what its statements write only if they all succeed:

```tsx
await db.transaction(async tx => {
  const {lastInsertRowId} = await tx.run('INSERT INTO lists (name) VALUES (?)', ['Shopping']);
  for (const item of items) {
    await tx.run('INSERT INTO items (list, text) VALUES (?, ?)', [lastInsertRowId, item]);
  }
});
```

If the function throws, or a statement fails, what it wrote is undone, and the promise rejects.
Run its statements on `tx`. The database's other statements wait until it ends, so none runs in
it: one the function runs on `db`, rather than `tx`, would wait for the transaction, which waits for
the function, and never run. While it's open, a synchronous statement that reads runs in it, and
one that writes throws. `transactionSync` runs a function of synchronous statements in a
transaction.

### Migrations

`migrate` brings the database's tables up to date. Give it every migration the app has, in order:
it runs those the database hasn't, each in a transaction, and keeps how many it has run in the
database's `user_version`. Change the tables with a new migration at the end, never by changing
one that has run, which a user's database won't run again:

```tsx
await db.migrate([
  'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)',
  'ALTER TABLE notes ADD COLUMN done INTEGER NOT NULL DEFAULT 0',
]);
```

Run it as the app starts, before anything reads the database. A migration that fails leaves the
database as the ones before it left it.

## Drizzle

For an app with more than a few tables, [Drizzle](https://orm.drizzle.team/) gives a schema in
TypeScript, typed queries, and migrations it writes from the schema. It runs on the database
through its `sqlite-proxy` driver:

```sh
npm install drizzle-orm
npm install --save-dev drizzle-kit babel-plugin-inline-import @react-native/babel-preset
```

```ts
// db/schema.ts
import {integer, sqliteTable, text} from 'drizzle-orm/sqlite-core';

export const notes = sqliteTable('notes', {
  id: integer().primaryKey(),
  text: text().notNull(),
  done: integer({mode: 'boolean'}).notNull().default(false),
});
```

```ts
// drizzle.config.ts
import {defineConfig} from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: './db/schema.ts',
  out: './drizzle',
});
```

`npx drizzle-kit generate` writes a migration for each change to the schema, and
`drizzle/migrations.js`, which imports them, so they're in the app's bundle. Their `.sql` files
need a [Metro and a Babel config](/reference/app-json/#metro-and-babel) of the app's own: Metro
bundles them, and Babel's `inline-import` plugin makes each a string, in the app and in its Jest
tests:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

module.exports = config;
```

```js
// babel.config.js
module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [['inline-import', {extensions: ['.sql']}]],
};
```

Then connect Drizzle to the database, and run the migrations as the app starts:

```ts
// db/index.ts
import {openDatabaseSync, type SQLiteParams} from '@react-native-gtk/sqlite';
import {drizzle} from 'drizzle-orm/sqlite-proxy';

import migrations from '../drizzle/migrations';
import * as schema from './schema';

const database = openDatabaseSync('app.db');

export const db = drizzle(
  async (sql, params, method) => {
    if (method === 'run') {
      await database.run(sql, params as SQLiteParams);
      return {rows: []};
    }
    const rows = await database.values(sql, params as SQLiteParams);
    return {rows: method === 'get' ? rows[0] : rows};
  },
  // What db.batch runs, in a transaction.
  queries =>
    database.transaction(async tx =>
      Promise.all(
        queries.map(async ({sql, params, method}) => {
          const rows = await tx.values(sql, params as SQLiteParams);
          return {rows: method === 'get' ? rows[0] : rows};
        }),
      ),
    ),
  {schema},
);

export const migrate = () => database.migrate(Object.values(migrations.migrations));
```

```tsx
await migrate();
await db.insert(notes).values({text: 'Milk'});
const undone = await db.select().from(notes).where(eq(notes.done, false));
```

Write what must succeed together with `db.batch([...])`, which runs in one of the database's
transactions. Drizzle's own `db.transaction` runs its statements through the driver one by one, so
the app's other statements can run in it while it's open.

Kysely, or any other library that runs SQL through a function, connects the same way.

## Where they are

The databases are in a `databases` directory, in the app's data directory: in Flatpak,
`~/.var/app/<application ID>/data/<application ID>/databases`. `deleteDatabase` deletes one, and
`':memory:'` opens a database in memory, which the app loses as it ends.

## Testing

In [Jest](/guides/testing-apps/#clipboard-files-notifications-and-video), the databases are in memory, on
Node's SQLite, so tests run the app's real SQL. Each test starts without them, as a new app does.
