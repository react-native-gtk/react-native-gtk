import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Two buttons, 200 by 48, at (24, 24) and (24, 96). The second is under an
// overlay with pointerEvents="none", which presses go through.
export default function Touch() {
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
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
});
