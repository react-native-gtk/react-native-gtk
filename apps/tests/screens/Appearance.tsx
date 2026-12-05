import {useState} from 'react';
import {
  Appearance as AppearanceAPI,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

// The color scheme, as useColorScheme reports it, with a GTK switch and text
// input that follow it, and text and a text input without a color, which are
// in the theme's. Buttons 100 by 40 at y 24 set the app's scheme:
// Light at x 24, Dark at x 132, System at x 240.
export default function Appearance() {
  const colorScheme = useColorScheme();
  const [changes, setChanges] = useState<string[]>([]);
  const dark = colorScheme === 'dark';
  const choose = (scheme: 'light' | 'dark' | 'unspecified') => {
    AppearanceAPI.setColorScheme(scheme);
    setChanges(current => [...current, scheme]);
  };
  const textStyle = [styles.text, dark && styles.darkText];
  return (
    <View style={[styles.screen, dark && styles.darkScreen]}>
      <View style={styles.row}>
        <Button label="Light" onPress={() => choose('light')} />
        <Button label="Dark" onPress={() => choose('dark')} />
        <Button label="System" onPress={() => choose('unspecified')} />
      </View>
      <Text style={textStyle}>useColorScheme: {colorScheme}</Text>
      <Text style={textStyle}>Chosen: {changes.length > 0 ? changes.join(', ') : 'none'}</Text>
      <View style={styles.row}>
        <Switch value={true} />
        <TextInput placeholder="Follows the scheme" style={styles.input} />
      </View>
      <View style={styles.row}>
        <Text style={styles.plainText}>In the theme's color</Text>
        <TextInput defaultValue="Also the theme's" style={styles.plainInput} />
      </View>
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, backgroundColor: '#ffffff'},
  darkScreen: {backgroundColor: '#222226'},
  row: {flexDirection: 'row', alignItems: 'center', gap: 8},
  text: {fontSize: 15, color: '#3d3846'},
  darkText: {color: '#ffffff'},
  plainText: {fontSize: 15},
  plainInput: {width: 240, height: 40, paddingHorizontal: 12, fontSize: 15},
  button: {
    width: 100,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: 'bold', color: '#ffffff'},
  input: {
    width: 240,
    height: 40,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#3d3846',
    borderWidth: 1,
    borderColor: '#9a9996',
    borderRadius: 6,
  },
});
