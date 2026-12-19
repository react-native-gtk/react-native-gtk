import {AppWindow, TitleBar} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// The window's title bar, which shows until a TitleBar hides it, in a window
// 640 by 480, as it isn't full screen. A text at the top says what's
// mounted. Buttons 160 by 40 along the window's bottom, which stays where it
// is as the title bar comes and goes, from (24, 416): Hide, which mounts a
// hidden TitleBar or unmounts it; Show Over, at (208, 416), which mounts a
// TitleBar that shows the title bar after it, or unmounts it; and New
// Window, at (392, 416), which opens a window of this screen, titled Second,
// with its own title bar.
export default function TitleBarScreen() {
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.screen}>
      {hidden && <TitleBar hidden />}
      {shown && <TitleBar />}
      <Text style={styles.text}>
        Hidden: {hidden ? 'mounted' : 'none'}, shown: {shown ? 'mounted' : 'none'}
      </Text>
      <View style={styles.buttons}>
        <Button label="Hide" onPress={() => setHidden(value => !value)} />
        <Button label="Show Over" onPress={() => setShown(value => !value)} />
        <Button label="New Window" onPress={() => AppWindow.open('TitleBar', {title: 'Second'})} />
      </View>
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
  screen: {flex: 1, padding: 24},
  text: {fontSize: 15, color: '#3d3846'},
  buttons: {position: 'absolute', left: 24, bottom: 24, flexDirection: 'row', gap: 24},
  button: {
    width: 160,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#3584e4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {color: 'white', fontSize: 15},
});
