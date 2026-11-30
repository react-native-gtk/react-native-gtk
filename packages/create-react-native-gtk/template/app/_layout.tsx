import {Shortcuts} from '@react-native-gtk/gtk/shortcuts';
import {AppWindow} from '@react-native-gtk/gtk/window';
import {Stack} from '@react-native-gtk/router';
import {StyleSheet} from 'react-native';
import {displayName} from '../app.json';

// GNOME's standard shortcuts, which the app keeps or changes: Ctrl+Q quits,
// and Ctrl+W closes the window.
const shortcuts = {'<Control>q': AppWindow.quit, '<Control>w': AppWindow.close};

export default function RootLayout() {
  return (
    <Shortcuts style={styles.root} shortcuts={shortcuts}>
      <Stack>
        <Stack.Screen name="index" options={{title: displayName}} />
        <Stack.Screen name="details" options={{title: 'Details'}} />
      </Stack>
    </Shortcuts>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
});
