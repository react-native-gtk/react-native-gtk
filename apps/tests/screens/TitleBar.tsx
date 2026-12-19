import {AppWindow, useAppWindow, useWindowState} from '@react-native-gtk/gtk';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A window's title bar, which the tests app's windows have none of
// (`gtk.window.titleBar`), unless AppWindow.open asks for one, and which hides
// in full screen. The main window is 640 by 480. A text at (24, 24) says which
// window this is. Buttons 160 by 40 in a row from (24, 64), below the title
// bar where the window has one, 46 high: With Title Bar, which opens a window
// of this screen, 560 by 360, titled Second, with a title bar; App's, at
// (208, 64), which opens one as the app's windows are; and Full Screen, at
// (392, 64), which makes this window full screen, or leaves it.
export default function TitleBarScreen({titleBar}: {titleBar?: 'shown' | 'app'}) {
  const window = useAppWindow();
  const {fullscreen} = useWindowState();
  const open = (props: {titleBar: 'shown' | 'app'}, titleBarShown?: boolean) =>
    AppWindow.open('TitleBar', {
      initialProps: props,
      title: 'Second',
      width: 560,
      height: 360,
      titleBar: titleBarShown,
    });
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        {titleBar == null ? 'Main window' : `Opened, title bar: ${titleBar}`}
      </Text>
      <View style={styles.buttons}>
        <Button label="With Title Bar" onPress={() => open({titleBar: 'shown'}, true)} />
        <Button label="App's" onPress={() => open({titleBar: 'app'})} />
        <Button
          label={fullscreen ? 'Leave' : 'Full Screen'}
          onPress={() => window.setFullscreen(!fullscreen)}
        />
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
  screen: {flex: 1, padding: 24, gap: 16},
  text: {fontSize: 15, lineHeight: 24, color: '#3d3846'},
  buttons: {flexDirection: 'row', gap: 24},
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
