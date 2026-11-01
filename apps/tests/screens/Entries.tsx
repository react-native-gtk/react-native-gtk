import {Entry} from '@react-native-gtk/gtk/entry';
import {useState} from 'react';
import {Button, PlatformColor, StyleSheet, Text, View} from 'react-native';

// Real GtkEntries, 300 wide from (24, 24), in a column with 12 between them: one
// JavaScript controls, with a placeholder; one with text of its own; and one not
// editable; then what the first has, and what it submitted; and a Clear button,
// with libadwaita at (24, 162) to (97, 196).
export default function Entries() {
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  return (
    <View style={styles.screen}>
      <Entry
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => setSubmitted(text)}
        placeholder="Type here"
        accessibilityLabel="Name"
        style={styles.entry}
      />
      <Entry defaultValue="Its own text" style={styles.entry} />
      <Entry defaultValue="Not editable" editable={false} style={styles.entry} />
      <View style={styles.row}>
        <Button title="Clear" onPress={() => setText('')} />
        <Text style={styles.text}>
          Text: {text}, submitted: {submitted}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 12,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  entry: {width: 300},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  text: {color: PlatformColor('window-fg-color')},
});
