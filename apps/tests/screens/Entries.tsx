import {Entry, PasswordEntry, SearchEntry} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {Button, PlatformColor, StyleSheet, Text, View} from 'react-native';

// Real GtkEntries, 300 wide from (24, 24), in a column with 12 between them: one
// JavaScript controls, with a placeholder; one with text of its own; and one not
// editable; then what the first has, and what it submitted; and a Clear button,
// with libadwaita at (24, 162) to (97, 196). Below it, at (24, 208) and
// (24, 254), a search entry and a password entry JavaScript controls, whose peek
// icon is at (306, 271), and what they have, at (24, 300). A search entry's clear
// icon is at (306, 225).
export default function Entries() {
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [search, setSearch] = useState('');
  const [password, setPassword] = useState('');
  return (
    <View style={styles.screen}>
      <Entry
        value={text}
        onChangeText={setText}
        onSubmitEditing={event => setSubmitted(event.nativeEvent.text)}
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
      <SearchEntry
        value={search}
        onChangeText={setSearch}
        placeholder="Search"
        style={styles.entry}
      />
      <PasswordEntry
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        style={styles.entry}
      />
      <Text style={styles.text}>
        Search: {search}, password: {password}
      </Text>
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
