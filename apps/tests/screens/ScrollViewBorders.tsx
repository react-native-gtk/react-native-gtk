import {useRef} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance} from 'react-native';

const ITEMS = Array.from({length: 10}, (_, index) => index + 1);

// Two lists, 200 by 160, at (24, 24) and (248, 24), with half-transparent
// borders, 16 on the left and the top and 4 on the right and the bottom, that
// their content scrolls within, rather than under: the first scrolls down, its
// rows 40 high, and the second sideways, its items 60 wide. A button, 200 by
// 40 at (24, 208), scrolls both to their ends.
export default function ScrollViewBorders() {
  const verticalRef = useRef<ScrollViewInstance>(null);
  const horizontalRef = useRef<ScrollViewInstance>(null);
  return (
    <View style={styles.screen}>
      <View style={styles.lists}>
        <ScrollView ref={verticalRef} style={styles.list}>
          {ITEMS.map(item => (
            <View key={item} style={[styles.row, item % 2 === 0 && styles.even]}>
              <Text style={styles.text}>Row {item}</Text>
            </View>
          ))}
        </ScrollView>
        <ScrollView ref={horizontalRef} horizontal style={styles.list}>
          {ITEMS.map(item => (
            <View key={item} style={[styles.item, item % 2 === 0 && styles.even]}>
              <Text style={styles.text}>{item}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
      <Pressable
        onPress={() => {
          verticalRef.current?.scrollToEnd({animated: false});
          horizontalRef.current?.scrollToEnd({animated: false});
        }}
        style={styles.button}>
        <Text style={styles.buttonLabel}>Scroll to End</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 24, alignItems: 'flex-start', backgroundColor: '#ffffff'},
  lists: {flexDirection: 'row', gap: 24},
  list: {
    flexGrow: 0,
    width: 200,
    height: 160,
    borderLeftWidth: 16,
    borderTopWidth: 16,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderColor: 'rgba(0, 128, 0, 0.5)',
  },
  row: {height: 40, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#99c1f1'},
  item: {width: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: '#99c1f1'},
  even: {backgroundColor: '#f9f06b'},
  text: {fontSize: 15, color: '#3d3846'},
  button: {
    width: 200,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
});
