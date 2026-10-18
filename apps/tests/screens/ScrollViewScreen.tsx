import {useRef, useState} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';

const ROWS = Array.from({length: 30}, (_, index) => index + 1);

// A button, 200 by 40 at (24, 24), that scrolls the list below it by eight
// rows.
export default function ScrollViewScreen() {
  const [scrollY, setScrollY] = useState(0);
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={() =>
            scrollViewRef.current?.scrollTo({y: 320, animated: false})
          }
          style={styles.button}>
          <Text style={styles.buttonLabel}>Scroll to 320</Text>
        </Pressable>
        <Text style={styles.body}>Scrolled to {Math.round(scrollY)}</Text>
      </View>
      <ScrollView
        ref={scrollViewRef}
        style={styles.list}
        onScroll={event => setScrollY(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}>
        {ROWS.map(row => (
          <View key={row} style={styles.row}>
            <Text style={styles.body}>Row {row}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16},
  header: {flexDirection: 'row', alignItems: 'center', gap: 16},
  button: {
    width: 200,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  list: {
    flex: 1,
    width: 360,
    borderWidth: 1,
    borderColor: '#deddda',
    borderRadius: 12,
  },
  row: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0efee',
  },
  body: {fontSize: 15, color: '#3d3846'},
});
