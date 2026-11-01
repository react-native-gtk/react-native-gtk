import {useLayoutEffect, useRef, useState} from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';

const rowsTo = (count: number, first = 1) =>
  Array.from({length: count}, (_, index) => index + first);

function Rows({rows}: {rows: number[]}) {
  return rows.map(row => (
    <View key={row} style={styles.row}>
      <Text style={styles.text}>Row {row}</Text>
    </View>
  ));
}

// Lists 176 by 240 of rows 40 high, at (24, 24), (216, 24), (408, 24) and
// (600, 24), and a fifth at (24, 280). In the first, a list at its top, 80 high,
// scrolls sideways; in the second, one that does not scroll (scrollEnabled); in
// the third, one without its scrollbar, with nothing to scroll. The wheel over
// any of them scrolls the list around it. The fourth opens at row 11, and keeps
// it in place as a button, 176 by 40 at (216, 280), adds five rows above
// (maintainVisibleContentPosition). The fifth keeps its first row at its top
// (stickyHeaderIndices). A button at (408, 280) adds five rows to a sixth list,
// 176 by 240 at (408, 340), and scrolls to its end at once, in the same commit's
// layout effect, showing the new last row at its bottom. A button, 176 by 40 at
// (216, 340), makes the first list's next scrolling start an animated scroll to
// its end, then log how far that got, as the user's scrolling ends it short of
// there, and go back to its top. A seventh list, at (600, 340), has a refreshControl, which
// nothing on a desktop pulls, and shows its rows. An inverted list with two
// rows, 176 by 150 at (216, 400), shows them at its bottom, the first lowest; one
// sideways, 176 by 60 at (24, 530), at its right, the first furthest right.
export default function ScrollViewLists() {
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState(10);
  const endRef = useRef<ScrollViewInstance>(null);
  const animatedRef = useRef<ScrollViewInstance>(null);
  const furthest = useRef(0);
  const armed = useRef(false);
  useLayoutEffect(() => {
    endRef.current?.scrollToEnd({animated: false});
  }, [last]);
  return (
    <View style={styles.screen}>
      <ScrollView
        ref={animatedRef}
        style={[styles.list, {left: 24, top: 24}]}
        scrollEventThrottle={1}
        onScroll={event => {
          furthest.current = Math.max(
            furthest.current,
            event.nativeEvent.contentOffset.y,
          );
          if (!armed.current) {
            return;
          }
          armed.current = false;
          animatedRef.current?.scrollToEnd({animated: true});
          setTimeout(() => {
            // 80 of the inner list, 20 rows, less the list's own 240.
            console.log(
              furthest.current >= 640
                ? 'Animated scroll reached its end'
                : 'Animated scroll stopped short',
            );
            animatedRef.current?.scrollTo({y: 0, animated: false});
          }, 1000);
        }}>
        <ScrollView horizontal style={styles.inner}>
          <View style={styles.wide}>
            <Text style={styles.text}>Sideways</Text>
          </View>
        </ScrollView>
        <Rows rows={rowsTo(20)} />
      </ScrollView>
      <ScrollView style={[styles.list, {left: 216, top: 24}]}>
        <ScrollView scrollEnabled={false} style={styles.inner}>
          <Rows rows={rowsTo(5, 100)} />
        </ScrollView>
        <Rows rows={rowsTo(20)} />
      </ScrollView>
      <ScrollView style={[styles.list, {left: 408, top: 24}]}>
        <ScrollView showsVerticalScrollIndicator={false} style={styles.inner}>
          <View style={styles.short}>
            <Text style={styles.text}>Fits</Text>
          </View>
        </ScrollView>
        <Rows rows={rowsTo(20)} />
      </ScrollView>
      <ScrollView
        style={[styles.list, {left: 600, top: 24}]}
        contentOffset={{x: 0, y: 400}}
        maintainVisibleContentPosition={{minIndexForVisible: 0}}>
        <Rows rows={rowsTo(30 + 1 - first, first)} />
      </ScrollView>
      <ScrollView
        style={[styles.list, {left: 24, top: 280}]}
        stickyHeaderIndices={[0]}>
        <View style={styles.sticky}>
          <Text style={styles.text}>Sticky</Text>
        </View>
        <Rows rows={rowsTo(20)} />
      </ScrollView>
      <Pressable
        onPress={() => setFirst(current => current - 5)}
        style={[styles.button, {left: 216, top: 280}]}>
        <Text style={styles.text}>Add above</Text>
      </Pressable>
      <Pressable
        onPress={() => setLast(current => current + 5)}
        style={[styles.button, {left: 408, top: 280}]}>
        <Text style={styles.text}>Add, then end</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          armed.current = true;
        }}
        style={[styles.button, {left: 216, top: 340}]}>
        <Text style={styles.text}>Animate</Text>
      </Pressable>
      <ScrollView
        style={[styles.list, {left: 600, top: 340}]}
        refreshControl={<RefreshControl refreshing={false} />}>
        <Rows rows={rowsTo(20)} />
      </ScrollView>
      <FlatList
        inverted
        style={[styles.list, {left: 216, top: 400, height: 150}]}
        data={[1, 2]}
        keyExtractor={String}
        renderItem={({item}) => <Rows rows={[item]} />}
      />
      <FlatList
        inverted
        horizontal
        style={[styles.list, {left: 24, top: 530, height: 60}]}
        data={[1, 2]}
        keyExtractor={String}
        renderItem={({item}) => (
          <View style={styles.cell}>
            <Text style={styles.text}>{item}</Text>
          </View>
        )}
      />
      <ScrollView ref={endRef} style={[styles.list, {left: 408, top: 340}]}>
        <Rows rows={rowsTo(last)} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  list: {position: 'absolute', width: 176, height: 240},
  inner: {height: 80, backgroundColor: '#f9f06b'},
  wide: {width: 600, height: 80},
  short: {height: 40},
  row: {height: 40, justifyContent: 'center'},
  cell: {width: 60, height: 60, justifyContent: 'center'},
  sticky: {height: 40, justifyContent: 'center', backgroundColor: '#99c1f1'},
  button: {
    position: 'absolute',
    width: 176,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
