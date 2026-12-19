import {AppWindow, useAppWindow, useWindowState} from '@react-native-gtk/gtk';
import {Button} from '@react-native-gtk/widgets';
import {useEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';

// The app's window from JavaScript. A button in each row, 40 high, from
// (24, 24), one every 48: Maximize, Unmaximize, Fullscreen, Leave Fullscreen,
// Minimize, Set Title, Close and Quit. The window's state, which it logs as
// `AppWindow: <state>` as it changes, at y 416.
export default function AppWindowScreen() {
  const window = useAppWindow();
  const actions: [string, () => void][] = [
    ['Maximize', window.maximize],
    ['Unmaximize', window.unmaximize],
    ['Fullscreen', () => window.setFullscreen(true)],
    ['Leave Fullscreen', () => window.setFullscreen(false)],
    ['Minimize', window.minimize],
    ['Set Title', () => window.setTitle('Renamed')],
    ['Close', window.close],
    ['Quit', AppWindow.quit],
  ];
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
