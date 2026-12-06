import {AppWindow, Shortcuts, useAppWindow} from '@react-native-gtk/gtk/components';
import {Stack} from '@react-native-gtk/router';
import {StyleSheet} from 'react-native';
import {displayName} from '../app.json';

export default function RootLayout() {
  const window = useAppWindow();
  // GNOME's standard shortcuts, which the app keeps or changes: Ctrl+Q quits,
  // and Ctrl+W closes the window.
  const shortcuts = {'<Control>q': AppWindow.quit, '<Control>w': window.close};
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
