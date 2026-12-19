import {Banner, HeaderBar, ToolbarView} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A toolbar view: a header bar titled Mail, then, as a second top bar, the
// Offline banner, from y 43 to 89, whose Reconnect button, at (738, 66),
// hides it. The content starts below the banner, or at y 43 without it: a
// 160 by 40 Go Offline button at (24, 24) of it, which shows the banner again,
// the size React Native lays the banner out at, a 320-wide banner without a
// button, whose title wraps, and a hidden banner, which takes no room, above
// a line of text.
// Run with the widgets package.
export default function BannerScreen() {
  const [online, setOnline] = useState(false);
  const [size, setSize] = useState('none');
  return (
    <ToolbarView
      topBar={
        <>
          <HeaderBar title="Mail" />
          <Banner
            title="Offline"
            buttonLabel="Reconnect"
            onButtonPress={() => setOnline(true)}
            revealed={!online}
            onLayout={event => {
              const {width, height} = event.nativeEvent.layout;
              setSize(`${width} by ${height}`);
            }}
          />
        </>
      }>
      <View style={styles.content}>
        <Pressable onPress={() => setOnline(false)} style={styles.button}>
          <Text style={styles.text}>Go Offline</Text>
        </Pressable>
        <Text style={styles.text}>Banner laid out at {size}</Text>
        <View style={styles.narrow}>
          <Banner title="Showing messages from the cache, as the server can't be reached" />
        </View>
        <Banner title="Hidden" buttonLabel="Show" revealed={false} />
        <Text style={styles.text}>Below the hidden banner</Text>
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
  narrow: {width: 320},
});
