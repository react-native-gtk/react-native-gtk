import {useState} from 'react';
import {Pressable, StyleSheet, Text, TextInput, View} from 'react-native';

// A controlled single-line input with submit and a Clear button, and an
// uncontrolled multiline one. The input is at (24, 24), 300 by 40; Clear at
// (332, 24), 80 by 40.
export default function TextInputScreen() {
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <TextInput
          autoFocus
          value={name}
          onChangeText={setName}
          onSubmitEditing={event => setSubmitted(event.nativeEvent.text)}
          placeholder="Type your name"
          style={[styles.input, styles.singleLine]}
        />
        <Pressable onPress={() => setName('')} style={styles.button}>
          <Text style={styles.buttonLabel}>Clear</Text>
        </Pressable>
      </View>
      <Text style={styles.body}>
        {submitted != null
          ? `Submitted: ${submitted}`
          : `Live: ${name} (${name.length} characters)`}
      </Text>
      <TextInput
        multiline
        placeholder="Notes, over several lines"
        style={[styles.input, styles.multiline]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  row: {flexDirection: 'row', gap: 8},
  input: {
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#c0bfbc',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    fontSize: 15,
    color: '#241f31',
  },
  singleLine: {width: 300, height: 40},
  multiline: {width: 388, height: 80, paddingVertical: 8},
  button: {
    width: 80,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  body: {fontSize: 15, color: '#3d3846'},
});
