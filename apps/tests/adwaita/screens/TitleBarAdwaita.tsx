import {Dialog, HeaderBar, ToolbarView} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// The window's title bar, with the widgets package's header bars, in a
// window 800 by 600, as it isn't full screen. Buttons 160 by 40 along the
// window's bottom, which stays where it is as the title bar comes and goes,
// from (24, 536): Header Bar, which shows a toolbar view
// with a header bar titled Notes over the screen, which hides the window's
// title bar, or takes it away; and Dialog, at (208, 536), which opens a
// dialog with a header bar of its own, which leaves the window's title bar
// as it is. Run with the widgets package.
export default function TitleBarAdwaita() {
  const [headerBar, setHeaderBar] = useState(false);
  const [dialog, setDialog] = useState(false);
  const buttons = (
    <View style={styles.buttons}>
      <Button label="Header Bar" onPress={() => setHeaderBar(value => !value)} />
      <Button label="Dialog" onPress={() => setDialog(true)} />
    </View>
  );
  return (
    <View style={styles.screen}>
      {headerBar ? (
        <ToolbarView topBar={<HeaderBar title="Notes" />}>
          <Text style={styles.text}>With a header bar</Text>
        </ToolbarView>
      ) : (
        <Text style={styles.text}>Without a header bar</Text>
      )}
      {buttons}
      <Dialog
        visible={dialog}
        title="Settings"
        contentWidth={360}
        contentHeight={240}
        onRequestClose={() => setDialog(false)}>
        <ToolbarView topBar={<HeaderBar />}>
          <Text style={styles.text}>In a dialog</Text>
        </ToolbarView>
      </Dialog>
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
  screen: {flex: 1},
  text: {fontSize: 15, color: '#3d3846', padding: 24},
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
