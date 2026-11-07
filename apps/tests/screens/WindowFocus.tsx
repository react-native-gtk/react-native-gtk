import {useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';

// What keeps the keyboard focus while another window has it, as an alert
// does. An input that clears its text as it takes the focus, 240 by 40 at
// (24, 24), and a button, 160 by 40 at (24, 80), focusable, which opens an
// alert with OK. Neither loses the focus, nor takes it again, while the
// alert shows. The focus and blur events are listed from y 136.
export default function WindowFocus() {
  const [events, setEvents] = useState<string[]>([]);
  const log = (name: string) => ({
    onFocus: () => setEvents(current => [...current, `${name} focus`]),
    onBlur: () => setEvents(current => [...current, `${name} blur`]),
  });
  return (
    <View style={styles.screen}>
      <TextInput clearTextOnFocus style={styles.input} {...log('Input')} />
      <Pressable
        onPress={() => Alert.alert('Saved', 'The draft is saved.', [{text: 'OK'}])}
        style={styles.button}
        {...log('Button')}>
        <Text style={styles.buttonLabel}>Show alert</Text>
      </Pressable>
      <View style={styles.log}>
        {events.length > 0 ? (
          events.map((event, index) => (
            <Text key={index} style={styles.body}>
              {event}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No events</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  input: {
    position: 'absolute',
    left: 24,
    top: 24,
    width: 240,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#9a9996',
    fontSize: 15,
    color: '#3d3846',
  },
  button: {
    position: 'absolute',
    left: 24,
    top: 80,
    width: 160,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: 'bold', color: '#ffffff'},
  log: {position: 'absolute', left: 24, top: 136, gap: 4},
  body: {fontSize: 13, color: '#3d3846'},
});
