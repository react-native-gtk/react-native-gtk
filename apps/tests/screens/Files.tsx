import {Directory, File, Paths} from '@react-native-gtk/file-system';
import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// What the file system package's File does, one line each from (24, 24), in
// a directory of the cache it makes anew: text written, appended to and read
// back, bytes, a file's info, name, extension and parent, a copy, one onto
// it, and one that overwrites it, a move, what the directory lists, reading
// a missing file, and bytes that are not text as text, then deleting the
// directory, and deleting it again. Logs "Files: done" once it has all.
export default function Files() {
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => {
    run(line => setLines(current => [...current, line])).then(() => setDone(true));
  }, []);
  useLogWhenDone('Files: done', done);
  return (
    <View style={styles.screen}>
      {lines.map(line => (
        <Text key={line} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

async function run(show: (line: string) => void) {
  const directory = new Directory(Paths.cache, 'files');
  if (directory.exists) {
    directory.delete();
  }
  directory.create();
  const notes = new File(directory, 'notes.txt');

  await notes.write('Hello');
  await notes.write(', world', {append: true});
  show(`Text: ${await notes.text()}, exists: ${String(notes.exists)}`);

  const data = new File(directory, 'data.bin');
  await data.write(new Uint8Array([0, 1, 254, 255]).subarray(1));
  show(`Bytes: ${(await data.bytes()).join(' ')}`);

  const info = notes.info();
  show(
    `Info: ${info?.size} bytes, ${info?.type}, ` +
      `recent: ${String(Date.now() - (info?.modified.getTime() ?? 0) < 60_000)}`,
  );
  show(`Name: ${notes.name}, ${notes.extension}, in ${notes.parent.name}`);

  const copies = new Directory(directory, 'copies');
  copies.create();
  const copy = await notes.copy(copies);
  show(`Copy: ${copy.uri.slice(directory.uri.length)}, ${await copy.text()}`);
  show(`Copy again: ${await attempt(() => notes.copy(copies))}`);
  await data.copy(copy, {overwrite: true});
  show(`Copy over: ${(await copy.bytes()).join(' ')}`);

  const moved = await notes.move(new File(directory, 'moved.txt'));
  show(`Move: ${String(notes.exists)}, ${moved.name}, ${String(moved.exists)}`);

  show(
    `List: ${directory
      .list()
      .map(entry => (entry instanceof Directory ? `${entry.name}/` : entry.name))
      .join(', ')}`,
  );
  show(`Missing: ${await attempt(() => new File(directory, 'missing').text())}`);
  show(`Not text: ${await attempt(() => new File(directory, 'data.bin').text())}`);
  show(`Missing info: ${String(new File(directory, 'missing').info())}`);

  directory.delete();
  show(`Deleted: ${String(directory.exists)}`);
  show(`Deleted again: ${await attempt(async () => directory.delete())}`);
}

// What an attempt does: nothing, or the error it throws, without the path in
// the tests' home.
async function attempt(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return 'done';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.replace(/ “?\/.*: /, ': ');
  }
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
