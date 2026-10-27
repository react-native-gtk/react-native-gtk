import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A toolbar view that fills the window: a header bar, as tall as libadwaita
// makes it, then the content, then a 48-pixel bottom bar. The content shows
// the size React Native lays it out at, which GTK gives it, and a 160 by 40
// button at (24, 24) of it, which counts its presses; a green line marks its
// bottom edge. The bottom bar is hidden from assistive technologies, and
// the toolbar view becomes the main landmark once the button is pressed.
// Run with the Adwaita package.
export default function ToolbarScreen() {
  const [presses, setPresses] = useState(0);
  const [size, setSize] = useState('none');
  return (
    <ToolbarView
      role={presses > 0 ? 'main' : undefined}
      topBar={<HeaderBar title="Notes" subtitle="A toolbar view" />}
      bottomBar={
        <View style={styles.bottomBar} aria-hidden>
          <Text style={styles.text}>A bottom bar</Text>
        </View>
      }
      bottomBarStyle="raised">
      <View
        style={styles.content}
        onLayout={event => {
          const {width, height} = event.nativeEvent.layout;
          setSize(`${width} by ${height}`);
        }}>
        <Pressable
          onPress={() => setPresses(count => count + 1)}
          style={styles.button}>
          <Text style={styles.text}>Pressed {presses} times</Text>
        </Pressable>
        <Text style={styles.text}>Content laid out at {size}</Text>
        <View style={styles.bottomEdge} />
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 16, alignItems: 'flex-start'},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
  bottomEdge: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: '#2ec27e',
  },
  bottomBar: {height: 48, justifyContent: 'center', paddingHorizontal: 24},
});
