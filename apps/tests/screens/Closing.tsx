import {Directory, File, Paths} from '@react-native-gtk/file-system';
import {useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, TextInput, View} from 'react-native';

// What an app saves as its window closes: the text typed in the entry, at
// (24, 24), 300 x 36, which it writes to a file once AppState says the app
// is in the background, then appends to and reads back, each after the last
// is done. Logs `Closing: saved "<text>"` once it has read it.
export default function Closing() {
  const [text, setText] = useState('');
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') {
        save(latest.current);
      }
    });
    return () => subscription.remove();
  }, []);
  return (
    <View style={styles.screen}>
      <TextInput style={styles.input} value={text} onChangeText={setText} />
    </View>
  );
}

async function save(text: string) {
  const directory = new Directory(Paths.cache, 'closing');
  directory.create({idempotent: true});
  const draft = new File(directory, 'draft.txt');
  await draft.write(text);
  await draft.write('.', {append: true});
  console.log(`Closing: saved "${await draft.text()}"`);
}

const styles = StyleSheet.create({
  screen: {padding: 24},
  input: {width: 300, height: 36, borderWidth: 1, borderColor: '#9a9996', borderRadius: 6},
});
