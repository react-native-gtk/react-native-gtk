import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A header bar whose start holds a toggle at (6, 6) and a box at (92, 6), and
// whose end a box at (600, 6), each 80 by 34 in a slot of its own, which
// libadwaita spaces as its own children. The toggle shows a box before itself
// at the start, at (6, 6), which moves the toggle to (92, 6) while it has the
// keyboard focus, and one before the end's box, at (514, 6).
// Run with the Adwaita package.
export default function HeaderBarSlotsScreen() {
  const [shown, setShown] = useState(false);
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Slots"
          start={
            <>
              {shown && <Box label="New" />}
              <Pressable onPress={() => setShown(value => !value)} style={styles.box}>
                <Text style={styles.text}>Toggle</Text>
              </Pressable>
              <Box label="Second" />
            </>
          }
          end={
            <>
              {shown && <Box label="End new" />}
              <Box label="End" />
            </>
          }
        />
      }>
      <View style={styles.content}>
        <Text style={styles.text}>{shown ? 'Shown' : 'Hidden'}</Text>
      </View>
    </ToolbarView>
  );
}

// Focusable, so GTK would move the focus to it if the toggle lost it.
function Box({label}: {label: string}) {
  return (
    <Pressable onPress={() => {}} style={styles.box}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24},
  box: {
    width: 80,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
