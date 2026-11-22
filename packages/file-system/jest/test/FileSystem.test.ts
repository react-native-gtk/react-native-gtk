import {Directory, File, Paths} from '@react-native-gtk/file-system';
import {chooseFiles} from '@react-native-gtk/file-system/jest';

test("writes and reads files in the app's directories", async () => {
  const notes = new Directory(Paths.document, 'notes');
  expect(notes.exists).toBe(false);
  notes.create();
  const file = new File(notes, 'today.md');
  await file.write('# Today');
  await file.write('\nMilk', {append: true});

  expect(await file.text()).toBe('# Today\nMilk');
  expect(file.info()).toMatchObject({size: 12, type: 'text/markdown'});
  expect(notes.list().map(entry => entry.name)).toEqual(['today.md']);
  expect(Paths.document.uri).toBe('file:///app/data/');
});

test('starts each test empty', () => {
  expect(new Directory(Paths.document, 'notes').exists).toBe(false);
  expect(Paths.document.exists).toBe(true);
  expect(Paths.cache.exists).toBe(true);
});

test('fails as the file system does', async () => {
  const missing = new File(Paths.document, 'missing.txt');
  await expect(missing.text()).rejects.toThrow('No such file or directory');
  expect(() => missing.delete()).toThrow('No such file or directory');
  await expect(new File(Paths.document, 'a', 'b.txt').write('')).rejects.toThrow(
    'No such file or directory',
  );

  const file = new File(Paths.document, 'a.txt');
  await file.write('a');
  await expect(file.copy(new File(Paths.document, 'a.txt'))).rejects.toThrow('exists');
  expect(() => Paths.document.create()).toThrow('File exists');
  await new File(Paths.document, 'bytes').write(new Uint8Array([0xff]));
  await expect(new File(Paths.document, 'bytes').text()).rejects.toThrow('Not UTF-8 text');
});

test('copies, moves and deletes', async () => {
  const file = new File(Paths.document, 'a.txt');
  await file.write('a');
  const copy = await file.copy(Paths.cache);
  await file.move(new File(Paths.document, 'b.txt'));
  expect(new File(Paths.document, 'a.txt').exists).toBe(false);
  expect(await new File(Paths.document, 'b.txt').text()).toBe('a');
  expect(await copy.text()).toBe('a');

  new Directory(Paths.cache, 'x', 'y').create({intermediates: true});
  new Directory(Paths.cache, 'x').delete();
  expect(new Directory(Paths.cache, 'x', 'y').exists).toBe(false);
});

test("answers the app's file dialogs as the test says", async () => {
  const picked = new File(Paths.document, 'picked.txt');
  chooseFiles([picked]);
  expect((await File.pick())?.uri).toBe(picked.uri);

  chooseFiles(null);
  expect(await File.pickSave({name: 'notes.txt'})).toBeNull();

  await expect(File.pick()).rejects.toThrow('call chooseFiles first');
});
