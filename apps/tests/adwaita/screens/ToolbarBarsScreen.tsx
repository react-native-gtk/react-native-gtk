import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A toolbar view whose header bar has a 96 by 34 button at its end, at
// (584, 6), which adds a 40-pixel second top bar below the header bar, or
// removes it. libadwaita makes the header bar 46 high alone; with another
// top bar, it makes it 40, at (0, 3), with the second bar at (0, 43), and
// the content at (0, 86). The content has a button of the same size that
// does the same, at (24, 70), or (24, 110) with the second bar, which counts
// its presses, and shows the size React Native lays the header bar out at,
// which GTK gives it.
// Run with the Adwaita package.
export default function ToolbarBarsScreen() {
  const [secondBar, setSecondBar] = useState(false);
  const [size, setSize] = useState('none');
  const [presses, setPresses] = useState(0);
  return (
    <ToolbarView
      topBar={
        <>
          <HeaderBar
            title="Bars"
            onLayout={event => {
              const {width, height} = event.nativeEvent.layout;
              setSize(`${width} by ${height}`);
            }}
            end={
              <Pressable onPress={() => setSecondBar(shown => !shown)} style={styles.button}>
                <Text style={styles.text}>{secondBar ? 'Remove bar' : 'Add bar'}</Text>
              </Pressable>
            }
          />
          {secondBar && (
            <View style={styles.secondBar}>
              <Text style={styles.text}>A second top bar</Text>
            </View>
          )}
        </>
      }>
      <View style={styles.content}>
        <Pressable
          onPress={() => {
            setPresses(count => count + 1);
            setSecondBar(shown => !shown);
          }}
          style={styles.button}>
          <Text style={styles.text}>Toggle</Text>
        </Pressable>
        <Text style={styles.text}>Header bar laid out at {size}</Text>
        <Text style={styles.text}>Pressed {presses} times</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 12},
  button: {
    width: 96,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  secondBar: {height: 40, justifyContent: 'center', paddingHorizontal: 24},
  text: {fontSize: 15, color: '#3d3846'},
});
