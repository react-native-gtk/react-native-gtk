import {Shortcuts} from '@react-native-gtk/gtk/components';
import {useEffect, useState} from 'react';
import {
  DevMenu as ReactNativeDevMenu,
  DevSettings,
  Pressable,
  StyleSheet,
  Text,
} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// React Native's dev menu, which Ctrl+M opens. Buttons, 200 by 48, at
// (24, 24) and (24, 88): one counts its presses, which a reload sets back to
// none, and one makes the screen take Ctrl+M itself, which then counts below
// them, at (24, 152). Adds Say Hello to the menu, which counts below, at
// (24, 187). A button below, at (24, 222), opens the menu as DevMenu.show
// does. Logs "DevMenu screen: shown" each time it starts.
export default function DevMenu() {
  const [presses, setPresses] = useState(0);
  const [takesShortcut, setTakesShortcut] = useState(false);
  const [shortcutPresses, setShortcutPresses] = useState(0);
  const [hellos, setHellos] = useState(0);
  useEffect(() => {
    DevSettings.addMenuItem('Say Hello', () => setHellos(count => count + 1));
  }, []);
  useLogWhenDone('DevMenu screen: shown', true);
  return (
    <Shortcuts
      style={styles.screen}
      shortcuts={takesShortcut ? {'<Control>m': () => setShortcutPresses(count => count + 1)} : {}}>
      <Button label={`Pressed ${presses} times`} onPress={() => setPresses(count => count + 1)} />
      <Button label="Take Ctrl+M" onPress={() => setTakesShortcut(true)} />
      <Text style={styles.label}>Ctrl+M pressed {shortcutPresses} times</Text>
      <Text style={styles.label}>Said hello {hellos} times</Text>
      <Button label="Show Dev Menu" onPress={() => ReactNativeDevMenu.show()} />
    </Shortcuts>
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
  screen: {flex: 1, padding: 24, gap: 16},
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
