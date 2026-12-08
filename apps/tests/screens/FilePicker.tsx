import {Button} from '@react-native-gtk/gtk/components';
import {Directory, File, Paths} from '@react-native-gtk/file-system';
import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

// The file system package's file dialogs, a button each, centered at
// (50, 40), (50, 86), (50, 132) and (50, 178): Open, which asks for a text
// file in the app's data directory; Open many, for several; Open
// directory; and Save, which suggests report.md, and writes it. Below them,
// from (24, 208), what each answered, a line each, which it logs as
// "File picker: <answer>". It makes notes.txt, todo.txt and projects/ in
// ~/.local/share/io.github.react_native_gtk.Tests first, then logs
// "File picker: ready".
export default function FilePicker() {
  const [answers, setAnswers] = useState<string[]>([]);
  const answer = (line: string) => {
    console.log(`File picker: ${line}`);
    setAnswers(current => [...current, line]);
  };
  useEffect(() => {
    (async () => {
      await new File(Paths.document, 'notes.txt').write('Notes');
      await new File(Paths.document, 'todo.txt').write('Todo');
      new Directory(Paths.document, 'projects').create({idempotent: true});
      console.log('File picker: ready');
    })();
  }, []);
  const text = {title: 'Open Notes', filters: [{name: 'Text', types: ['text/plain', '*.md']}]};
  const show = (name: string, action: () => Promise<string>) =>
    action().then(
      line => answer(`${name}: ${line}`),
      (error: Error) => answer(`${name}: ${error.message}`),
    );
  return (
    <View style={styles.screen}>
      <View style={styles.buttons}>
        <Button
          title="Open"
          onPress={() =>
            show('Open', async () => {
              const file = await File.pick({...text, startIn: Paths.document});
              return file == null ? 'cancelled' : `${file.name}, ${await file.text()}`;
            })
          }
        />
        <Button
          title="Open many"
          onPress={() =>
            show('Open many', async () => {
              const files = await File.pickMany(text);
              return files == null ? 'cancelled' : files.map(file => file.name).join(', ');
            })
          }
        />
        <Button
          title="Open directory"
          onPress={() =>
            show('Open directory', async () => {
              const directory = await Directory.pick({title: 'Open Project'});
              return directory == null
                ? 'cancelled'
                : `${directory.name}, exists: ${String(directory.exists)}`;
            })
          }
        />
        <Button
          title="Save"
          onPress={() =>
            show('Save', async () => {
              const file = await File.pickSave({
                name: 'report.md',
                filters: [{name: 'Markdown', types: ['*.md']}],
              });
              if (file == null) {
                return 'cancelled';
              }
              await file.write('# Report');
              return `${file.name}, ${await file.text()}`;
            })
          }
        />
      </View>
      {answers.map((line, index) => (
        <Text key={index} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  buttons: {alignItems: 'flex-start', gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
