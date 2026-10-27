import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Switch, Text, View} from 'react-native';

// A header bar with a 96 by 34 button at (6, 6), at its start, and at its
// end a switch at (532, 11), which makes the start's button 64 high, and the
// header bar 76 with it, and a 96 by 34 button at (584, 6).
// The buttons count their presses, which the content shows with the header
// bar's size.
// Run with the Adwaita package.
export default function HeaderBarScreen() {
  const [startPresses, setStartPresses] = useState(0);
  const [endPresses, setEndPresses] = useState(0);
  const [tall, setTall] = useState(false);
  const [size, setSize] = useState('none');
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Header bar"
          onLayout={event => {
            const {width, height} = event.nativeEvent.layout;
            setSize(`${width} by ${height}`);
          }}
          start={
            <Pressable
              onPress={() => setStartPresses(count => count + 1)}
              style={[styles.button, tall && styles.tall]}>
              <Text style={styles.text}>Start {startPresses}</Text>
            </Pressable>
          }
          end={
            <>
              <Switch value={tall} onValueChange={setTall} />
              <Pressable
                onPress={() => setEndPresses(count => count + 1)}
                style={styles.button}>
                <Text style={styles.text}>End {endPresses}</Text>
              </Pressable>
            </>
          }
        />
      }>
      <View style={styles.content}>
        <Text style={styles.text}>
          Pressed {startPresses} times at the start, {endPresses} at the end
        </Text>
        <Text style={styles.text}>Header bar laid out at {size}</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 16},
  button: {
    width: 96,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  tall: {height: 64},
  text: {fontSize: 15, color: '#3d3846'},
});
