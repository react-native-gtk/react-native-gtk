import {AppWindow, useWindowState} from '@react-native-gtk/gtk/components';
import {useEffect} from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';

const actions: [string, () => void][] = [
  ['Maximize', AppWindow.maximize],
  ['Unmaximize', AppWindow.unmaximize],
  ['Fullscreen', () => AppWindow.setFullscreen(true)],
  ['Leave Fullscreen', () => AppWindow.setFullscreen(false)],
  ['Minimize', AppWindow.minimize],
  ['Set Title', () => AppWindow.setTitle('Renamed')],
  ['Close', AppWindow.close],
  ['Quit', AppWindow.quit],
];

// The app's window from JavaScript. A button in each row, 40 high, from
// (24, 24), one every 48: Maximize, Unmaximize, Fullscreen, Leave Fullscreen,
// Minimize, Set Title, Close and Quit. The window's state, which it logs as
// `AppWindow: <state>` as it changes, at y 416.
export default function AppWindowScreen() {
  const {maximized, fullscreen, active} = useWindowState();
  const state = `maximized ${maximized}, fullscreen ${fullscreen}, active ${active}`;
  useEffect(() => console.log(`AppWindow: ${state}`), [state]);
  return (
    <View style={styles.screen}>
      {actions.map(([title, action]) => (
        <View key={title} style={styles.row}>
          <Button title={title} onPress={action} />
        </View>
      ))}
      <Text style={styles.text}>{state}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 8, backgroundColor: '#ffffff', alignItems: 'flex-start'},
  row: {height: 40, justifyContent: 'center'},
  text: {marginTop: 8, fontSize: 15, color: '#3d3846'},
});
