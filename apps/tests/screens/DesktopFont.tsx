import {useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';

// Text in the desktop's interface font, which it follows as it changes: a
// paragraph that wraps in a fixed width, a box as wide as its one line, a text
// input, and its text again, which typing renders anew; and text that sets its
// own family, which keeps it. From (24, 24), 300 wide; the input's center is
// at (174, 118), or (174, 138) in Adwaita Mono 11, whose paragraph takes a
// third line.
export default function DesktopFont() {
  const [typed, setTyped] = useState('Typed text');
  return (
    <View style={styles.screen}>
      <Text style={[styles.text, styles.paragraph]}>
        The quick brown fox jumps over the lazy dog, then naps in the sun.
      </Text>
      <View style={styles.row}>
        <Text style={[styles.text, styles.fitted]}>As wide as its text</Text>
      </View>
      <TextInput style={[styles.text, styles.input]} value={typed} onChangeText={setTyped} />
      <Text style={styles.text}>{typed}</Text>
      <Text style={[styles.text, styles.own]}>Its own family</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12, alignItems: 'flex-start'},
  text: {fontSize: 15, color: '#3d3846'},
  paragraph: {width: 300, backgroundColor: '#f6f5f4'},
  row: {flexDirection: 'row'},
  fitted: {backgroundColor: '#99c1f1'},
  input: {width: 300, borderWidth: 1, borderColor: '#9a9996', padding: 4},
  own: {fontFamily: 'Adwaita Sans'},
});
