import {useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';

// Lines of text are 18 high, in a column 520 wide, 24 from the left:
//
// - at y 24, selectable text, wrapping onto two lines;
// - at y 84, selectable text with a link, which starts about x 96;
// - at y 126, text that can't be selected, with two links;
// - at y 168, plain text, which isn't focusable;
// - at y 210, what the links counted;
// - at y 252, a text input 40 high, to paste into.
export default function TextSelection() {
  const [presses, setPresses] = useState<Record<string, number>>({});
  const press = (name: string) =>
    setPresses(current => ({...current, [name]: (current[name] ?? 0) + 1}));
  return (
    <View style={styles.screen}>
      <Text selectable style={styles.body}>
        Select these words with the mouse, then copy them somewhere else, as
        with any label in a GNOME application on the desktop.
      </Text>
      <Text selectable style={styles.body}>
        Before a{' '}
        <Text style={styles.link} onPress={() => press('selectable')}>
          selectable link
        </Text>{' '}
        and after it.
      </Text>
      <Text style={styles.body}>
        Read{' '}
        <Text style={styles.link} onPress={() => press('first')}>
          one link
        </Text>{' '}
        or{' '}
        <Text style={styles.link} onPress={() => press('second')}>
          another
        </Text>
        .
      </Text>
      <Text style={styles.body}>Plain text that can't be selected.</Text>
      <Text style={styles.body}>
        Selectable link: {presses.selectable ?? 0}, one link:{' '}
        {presses.first ?? 0}, another: {presses.second ?? 0}
      </Text>
      <TextInput style={styles.input} placeholder="Paste here" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 24, width: 568},
  body: {fontSize: 15, color: '#3d3846'},
  link: {color: '#1a5fb4', textDecorationLine: 'underline'},
  input: {height: 40, fontSize: 15, borderWidth: 1, borderColor: '#9a9996'},
});
