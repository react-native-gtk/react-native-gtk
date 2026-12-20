import {deleteDatabase, openDatabaseSync} from '@react-native-gtk/sqlite';
import {Storage} from '@react-native-gtk/sqlite/kv-store';

const NOTES = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL, data BLOB)';

test('runs statements, asynchronously and synchronously', async () => {
  const db = openDatabaseSync('app.db');
  await db.exec(NOTES);
  expect(await db.run('INSERT INTO notes (text) VALUES (?)', ['Milk'])).toEqual({
    changes: 1,
    lastInsertRowId: 1,
  });
  expect(
    db.runSync('INSERT INTO notes (text, data) VALUES (:text, :data)', {
      text: 'Eggs',
      data: new Uint8Array([1, 2]),
    }),
  ).toEqual({changes: 1, lastInsertRowId: 2});

  expect(await db.get('SELECT id, text FROM notes WHERE id = ?', [2])).toEqual({
    id: 2,
    text: 'Eggs',
  });
  expect(await db.get('SELECT * FROM notes WHERE id = ?', [3])).toBeNull();
  expect(db.allSync('SELECT text, data FROM notes ORDER BY id')).toEqual([
    {text: 'Milk', data: null},
    {text: 'Eggs', data: new Uint8Array([1, 2])},
  ]);
  expect(await db.values('SELECT id, text FROM notes ORDER BY id')).toEqual([
    [1, 'Milk'],
    [2, 'Eggs'],
  ]);
  expect(await db.run('SELECT * FROM notes')).toMatchObject({changes: 0});
  expect(await db.get("INSERT INTO notes (text) VALUES ('Bread') RETURNING id")).toEqual({id: 3});
  expect(openDatabaseSync('app.db')).toBe(db);
});

test('fails as SQLite does', async () => {
  const db = openDatabaseSync('app.db');
  await expect(db.all('SELECT * FROM missing')).rejects.toThrow('no such table: missing');
  expect(() => db.getSync('SELEC')).toThrow('syntax error');
  await expect(db.run('SELECT ?', [undefined as never])).rejects.toThrow("Can't bind parameter 1");
  expect(() => openDatabaseSync('../app.db')).toThrow("Not a database's name");
});

test('keeps databases between opens, and deletes them', async () => {
  let db = openDatabaseSync('app.db');
  db.execSync(NOTES);
  db.runSync("INSERT INTO notes (text) VALUES ('Milk')");
  await db.close();
  expect(() => db.getSync('SELECT 1')).toThrow('app.db is closed');

  db = openDatabaseSync('app.db');
  expect(db.getSync('SELECT count(*) AS count FROM notes')).toEqual({count: 1});
  await deleteDatabase('app.db');
  expect(openDatabaseSync('app.db').getSync('SELECT name FROM sqlite_master')).toBeNull();
});

test('opens a database anew once close is called', async () => {
  const db = openDatabaseSync('app.db');
  db.execSync(NOTES);
  const started = db.run("INSERT INTO notes (text) VALUES ('Milk')");
  const closed = db.close();
  await expect(db.get('SELECT 1')).rejects.toThrow('app.db is closed');
  expect(() => db.getSync('SELECT 1')).toThrow('app.db is closed');

  const reopened = openDatabaseSync('app.db');
  expect(reopened).not.toBe(db);
  await started;
  await closed;
  expect(reopened.getSync('SELECT text FROM notes')).toEqual({text: 'Milk'});
});

test('starts each test without databases', () => {
  expect(openDatabaseSync('app.db').getSync('SELECT name FROM sqlite_master')).toBeNull();
});

test('runs transactions, which undo what they wrote if they fail', async () => {
  const db = openDatabaseSync('app.db');
  await db.exec(NOTES);
  const count = () => db.getSync<{count: number}>('SELECT count(*) AS count FROM notes')?.count;

  expect(
    await db.transaction(async tx => {
      await tx.run("INSERT INTO notes (text) VALUES ('Milk')");
      return (await tx.get<{count: number}>('SELECT count(*) AS count FROM notes'))?.count;
    }),
  ).toBe(1);
  await expect(
    db.transaction(async tx => {
      await tx.run("INSERT INTO notes (text) VALUES ('Eggs')");
      throw new Error('Out of eggs');
    }),
  ).rejects.toThrow('Out of eggs');
  expect(count()).toBe(1);

  expect(() =>
    db.transactionSync(() => {
      db.runSync("INSERT INTO notes (text) VALUES ('Eggs')");
      throw new Error('Out of eggs');
    }),
  ).toThrow('Out of eggs');
  expect(count()).toBe(1);
  expect(db.transactionSync(() => db.runSync("INSERT INTO notes (text) VALUES ('Eggs')"))).toEqual({
    changes: 1,
    lastInsertRowId: 2,
  });
});

test("keeps the database's other statements out of a transaction", async () => {
  const db = openDatabaseSync('app.db');
  await db.exec(NOTES);
  let release = () => {};
  const held = new Promise<void>(resolve => {
    release = () => resolve();
  });
  const transaction = db.transaction(async tx => {
    await tx.run("INSERT INTO notes (text) VALUES ('Milk')");
    await held;
    throw new Error('Undone');
  });
  const outside = db.run("INSERT INTO notes (text) VALUES ('Eggs')");
  await new Promise<void>(resolve => setTimeout(() => resolve(), 0));

  // What it has written so far, which synchronous reads see, and writes can't
  // join.
  expect(db.allSync('SELECT text FROM notes')).toEqual([{text: 'Milk'}]);
  expect(() => db.runSync("INSERT INTO notes (text) VALUES ('Bread')")).toThrow(
    'A transaction is open on the database',
  );
  expect(() => db.execSync('DELETE FROM notes')).toThrow('A transaction is open on the database');

  release();
  await expect(transaction).rejects.toThrow('Undone');
  await outside;
  expect(db.allSync('SELECT text FROM notes')).toEqual([{text: 'Eggs'}]);
});

test('refuses asynchronous statements in a synchronous transaction', async () => {
  const db = openDatabaseSync('app.db');
  let started: Promise<unknown> = Promise.resolve();
  db.transactionSync(() => {
    started = db.exec(NOTES);
  });
  await expect(started).rejects.toThrow('An asynchronous statement in transactionSync');
});

test('runs the migrations it has yet to run', async () => {
  const migrations = [NOTES, 'ALTER TABLE notes ADD COLUMN done INTEGER NOT NULL DEFAULT 0'];
  const db = openDatabaseSync('app.db');
  await db.migrate(migrations.slice(0, 1));
  await db.run("INSERT INTO notes (text) VALUES ('Milk')");
  await db.migrate(migrations);
  db.migrateSync(migrations);
  expect(await db.all('SELECT text, done FROM notes')).toEqual([{text: 'Milk', done: 0}]);
  expect(db.getSync('PRAGMA user_version')).toEqual({user_version: 2});

  await expect(db.migrate([...migrations, 'CREATE TABLE broken ('])).rejects.toThrow(
    'Migration 3 failed',
  );
  expect(db.getSync('PRAGMA user_version')).toEqual({user_version: 2});
  expect(() => db.migrateSync(migrations.slice(0, 1))).toThrow(
    'app.db has run 2 migrations, and the app has 1',
  );
});

test('keeps strings by key', async () => {
  expect(Storage.getItemSync('theme')).toBeNull();
  await Storage.setItem('theme', 'dark');
  Storage.setItemSync('page', 'inbox');
  expect(await Storage.getItem('theme')).toBe('dark');
  expect(Storage.getAllKeysSync()).toEqual(['page', 'theme']);
  await Storage.removeItem('page');
  expect(await Storage.getAllKeys()).toEqual(['theme']);
  Storage.clearSync();
  expect(Storage.getItemSync('theme')).toBeNull();
  expect(() => Storage.setItemSync('count', 1 as never)).toThrow('A value is a string');
  await expect(Storage.setItem('count', undefined as never)).rejects.toThrow('A value is a string');
});
