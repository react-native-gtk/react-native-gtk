import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Two buttons, 200 by 48, at (24, 24) and (24, 96). The second is under an
// overlay with pointerEvents="none", which presses go through.
//
// Below them, at (24, 168), a pressable paragraph in lines 28 high: a nested
// pressable Text on the first line and on the second, and the paragraph's own
// text on the third. Each counts its presses, shown at (24, 276).
export default function Touch() {
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
  const [textPresses, setTextPresses] = useState<Record<string, number>>({});
  const pressText = (name: string) =>
    setTextPresses(current => ({...current, [name]: (current[name] ?? 0) + 1}));
  return (
    <View style={styles.screen}>
      <Pressable
        onPress={() => setFirst(count => count + 1)}
        style={({pressed}) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label}>Pressed {first} times</Text>
      </Pressable>
      <View>
        <Pressable
          onPress={() => setSecond(count => count + 1)}
          style={({pressed}) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.label}>Under overlay: {second}</Text>
        </Pressable>
        <View pointerEvents="none" style={styles.overlay} />
      </View>
      <Text style={styles.paragraph} onPress={() => pressText('paragraph')}>
        <Text style={styles.link} onPress={() => pressText('first')}>
          First link
        </Text>
        {'\n'}
        <Text style={styles.link} onPress={() => pressText('second')}>
          Second link
        </Text>
        {'\n'}Plain text
      </Text>
      <Text style={styles.body}>
        First link: {textPresses.first ?? 0}, second link:{' '}
        {textPresses.second ?? 0}, paragraph: {textPresses.paragraph ?? 0}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 24, alignItems: 'flex-start'},
  button: {
    width: 200,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {backgroundColor: '#1a5fb4'},
  label: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  overlay: {
    position: 'absolute',
    left: -8,
    top: -8,
    right: -8,
    bottom: -8,
    borderRadius: 12,
    backgroundColor: '#e01b2440',
  },
  paragraph: {fontSize: 17, lineHeight: 28, color: '#3d3846'},
  link: {color: '#1c71d8', textDecorationLine: 'underline'},
  body: {fontSize: 15, color: '#3d3846'},
});
