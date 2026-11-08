import {useState} from 'react';
import {DevSettings, Pressable, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Three buttons, 200 by 48, at (24, 24), (24, 88) and (24, 152): one counts
// its presses, one reloads the app, which starts again with no presses, and
// one runs JavaScript that never returns, as a stuck app does. Logs "Reload
// screen: shown" each time it starts. Run from Metro.
export default function Reload() {
  const [presses, setPresses] = useState(0);
  useLogWhenDone('Reload screen: shown', true);
  return (
    <View style={styles.screen}>
      <Button label={`Pressed ${presses} times`} onPress={() => setPresses(count => count + 1)} />
      <Button label="Reload" onPress={() => DevSettings.reload()} />
      <Button
        label="Hang"
        onPress={() => {
          console.log('Reload screen: hanging');
          for (;;) {}
        }}
      />
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16},
  button: {
    width: 200,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  label: {fontSize: 15, color: '#3d3846'},
});
