import {Clipboard} from '@react-native-gtk/clipboard';
import {Button} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';

// The clipboard package, a button each, centered at (50, 40), (50, 86),
// (50, 132) and (50, 178): Copy, which copies "Grüße, 🌍!"; Paste, which
// pastes; Has text, which asks whether the clipboard holds text; and Listen,
// which listens for its changes, and answers once the clipboard has. Below
// them, a text input, centered at (174, 222), to paste into and copy from
// with the keyboard, and from (24, 249), what each press answered, and each
// change, a line each, which it logs as "Clipboard: <answer>".
export default function ClipboardScreen() {
  const [answers, setAnswers] = useState<string[]>([]);
  const answer = (line: string) => {
    console.log(`Clipboard: ${line}`);
    setAnswers(current => [...current, line]);
  };
  return (
    <View style={styles.screen}>
      <View style={styles.buttons}>
        <Button
          title="Copy"
          onPress={() => {
            Clipboard.setString('Grüße, 🌍!');
            answer('Copy: copied');
          }}
        />
        <Button
          title="Paste"
          onPress={() =>
            Clipboard.getString().then(
              text => answer(`Paste: ${JSON.stringify(text)}`),
              (error: Error) => answer(`Paste: ${error.message}`),
            )
          }
        />
        <Button
          title="Has text"
          onPress={() => Clipboard.hasString().then(has => answer(`Has text: ${has}`))}
        />
        <Button
          title="Listen"
          onPress={() => {
            Clipboard.addListener(({hasString}) => answer(`Change: hasString ${hasString}`));
            // Once the clipboard has answered, after the listener, so a
            // change from then on comes to it.
            Clipboard.hasString().then(() => answer('Listen: listening'));
          }}
        />
      </View>
      <TextInput style={styles.input} placeholder="Paste here" />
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
  input: {width: 300, borderWidth: 1, borderColor: '#9a9996', padding: 4, fontSize: 15},
  text: {fontSize: 15, color: '#3d3846'},
});
