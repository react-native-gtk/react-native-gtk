import {type Database, deleteDatabase, openDatabaseSync} from '@react-native-gtk/sqlite';
import {Storage} from '@react-native-gtk/sqlite/kv-store';
import {Button} from '@react-native-gtk/widgets';
import {useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const MIGRATIONS = [
  'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)',
  'ALTER TABLE notes ADD COLUMN data BLOB',
];

// The SQLite package, in a database it makes anew: two buttons, centered at
// (55, 40) and (130, 40): Add, which adds a note in a transaction, and Fail,
// which adds one in a transaction that throws, so it's undone. Below them,
// from (24, 70), a line each: the database's migrations, statements that
// write and read, synchronously and asynchronously, with parameters by
// position and by name, text and bytes, a transaction that's undone and one
// that's kept, what a transaction that's open lets the database's other
// statements do, what goes wrong, the database closed and opened again, and
// the key-value store; then what each press did. Logs "SQLite: done" once it
// has all, and "SQLite: <answer>" for each press, such as "SQLite: Add: 5
// notes".
export default function SQLite() {
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const database = useRef<Database | null>(null);
  const show = (line: string) => setLines(current => [...current, line]);
  useEffect(() => {
    run(show).then(db => {
      database.current = db;
      setDone(true);
    });
  }, []);
  useLogWhenDone('SQLite: done', done);

  const answer = (line: string) => {
    console.log(`SQLite: ${line}`);
    show(line);
  };
  const count = (db: Database) => db.getSync<{count: number}>(COUNT)?.count;
  const add = async () => {
    const db = database.current;
    if (db == null) {
      return;
    }
    await db.transaction(async tx => {
      const {lastInsertRowId} = await tx.run('INSERT INTO notes (text) VALUES (?)', ['Added']);
      await tx.run('UPDATE notes SET text = ? WHERE id = ?', [
        `Added ${lastInsertRowId}`,
        lastInsertRowId,
      ]);
    });
    answer(`Add: ${count(db)} notes`);
  };
  const fail = async () => {
    const db = database.current;
    if (db == null) {
      return;
    }
    const error = await db
      .transaction(async tx => {
        await tx.run("INSERT INTO notes (text) VALUES ('Failed')");
        throw new Error('Failing on purpose');
      })
      .catch((caught: Error) => caught);
    answer(`Fail: undone by ${(error as Error).message}, ${count(db)} notes`);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.buttons}>
        <Button title="Add" onPress={add} />
        <Button title="Fail" onPress={fail} />
      </View>
      {lines.map((line, index) => (
        <Text key={index} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const COUNT = 'SELECT count(*) AS count FROM notes';

async function run(show: (line: string) => void): Promise<Database> {
  // What an earlier run left.
  await deleteDatabase('tests.db');
  await Storage.clear();

  let db = openDatabaseSync('tests.db');
  await db.migrate(MIGRATIONS);
  db.migrateSync(MIGRATIONS);
  show(
    `Migrated: version ${db.getSync<{user_version: number}>('PRAGMA user_version')?.user_version}`,
  );

  const first = await db.run('INSERT INTO notes (text, data) VALUES (?, ?)', [
    'Milk',
    new Uint8Array([1, 2, 3]),
  ]);
  const second = db.runSync('INSERT INTO notes (text) VALUES (:text)', {text: 'Crème brûlée ✓'});
  show(
    `Inserted: ${first.lastInsertRowId}, ${second.lastInsertRowId}, ${first.changes} change each`,
  );
  const milk = await db.get<{text: string; data: Uint8Array}>(
    'SELECT * FROM notes WHERE id = ?',
    [1],
  );
  show(`Read: ${milk?.text}, bytes ${[...(milk?.data ?? [])].join(' ')}`);
  show(`All: ${(await db.values('SELECT text FROM notes ORDER BY id')).join(', ')}`);
  show(`Missing: ${String(db.getSync('SELECT * FROM notes WHERE id = 99'))}`);

  const error = await db
    .transaction(async tx => {
      await tx.run("INSERT INTO notes (text) VALUES ('Bread')");
      throw new Error('Out of bread');
    })
    .catch((caught: Error) => caught.message);
  show(`Undone: ${error}, ${db.getSync<{count: number}>(COUNT)?.count} notes`);
  const kept = await db.transaction(async tx => {
    await tx.run("INSERT INTO notes (text) VALUES ('Eggs')");
    return (await tx.get<{count: number}>(COUNT))?.count;
  });
  show(`Kept: ${kept} notes`);

  // A transaction left open, while the database's other statements run.
  let release = () => {};
  const held = new Promise<void>(resolve => {
    release = () => resolve();
  });
  const open = db.transaction(async tx => {
    await tx.run("INSERT INTO notes (text) VALUES ('Butter')");
    await held;
  });
  const after = db.get<{count: number}>(COUNT);
  await new Promise<void>(resolve => setTimeout(() => resolve(), 100));
  show(
    `In a transaction: reads ${db.getSync<{count: number}>(COUNT)?.count} notes, ` +
      `writes: ${attempt(() => db.runSync("INSERT INTO notes (text) VALUES ('Jam')"))}`,
  );
  release();
  await open;
  show(`After it: ${(await after)?.count} notes`);

  show(`No table: ${await attemptAsync(() => db.all('SELECT * FROM missing'))}`);
  show(`Two statements: ${attempt(() => db.runSync('SELECT 1; SELECT 2'))}`);
  show(`Bad value: ${attempt(() => db.runSync('SELECT ?', [{} as never]))}`);
  show(`Bad name: ${attempt(() => openDatabaseSync('../tests.db'))}`);

  await db.close();
  show(`Closed: ${attempt(() => db.getSync(COUNT))}`);
  db = openDatabaseSync('tests.db');
  show(`Opened again: ${db.getSync<{count: number}>(COUNT)?.count} notes`);

  Storage.setItemSync('theme', 'dark');
  await Storage.setItem('page', 'inbox');
  show(
    `Stored: ${Storage.getItemSync('theme')}, ${await Storage.getItem('page')}, ` +
      `keys ${Storage.getAllKeysSync().join(' ')}`,
  );
  return db;
}

// What an attempt does: nothing, or the error it throws.
function attempt(action: () => unknown): string {
  try {
    action();
    return 'done';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function attemptAsync(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return 'done';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 4},
  buttons: {flexDirection: 'row', gap: 12, marginBottom: 8},
  text: {fontSize: 15, color: '#3d3846'},
});
