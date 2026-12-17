import {type ComponentRef, useRef, useState} from 'react';
import {
  DevSettings,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const ITEMS = Array.from({length: 8}, (_, index) => index + 1);
const ROWS = Array.from({length: 10}, (_, index) => index + 1);

// Left to right, a button, 240 by 40 at (24, 24), which forces right to left
// and reloads the app. Run from Metro.
//
// Right to left, it logs "Right-to-left screen: shown" once the horizontal
// scroll view has started at the right and the last two are measured, and lays out from the right edge, at
// x 776:
// - y 24: three focusable buttons, One, Two and Three, 100 by 40 from the
//   right, 8 apart, then the one that has the focus;
// - y 80: a switch, on, then its label;
// - y 136: a box, 360 by 40, with a square at `left: 8`, on its right, and
//   one after a `marginStart` of 48, then a box, 160 by 40, with a left
//   border of 4, on its right, and a right one of 12, on its left, and a
//   scroll view with the right one alone;
// - y 192: lines aligned auto, left and right, in a box 360 wide;
// - y 291: a text input, 360 by 40;
// - y 347: a button, 100 by 40 at (676, 359), that adds an item at the end of
//   the horizontal scroll view after it, 360 by 64, which has eight items 72
//   wide, 8 apart, then the scroll view's offset;
// - y 427: a vertical scroll view, 360 by 120, of ten rows, then a button, 100
//   by 40 at (308, 467), that adds an item at the start of the horizontal
//   scroll view after it, and shows its number. The scroll view, 200 by 64,
//   keeps the items it shows in place (maintainVisibleContentPosition);
// - y 563: an inverted horizontal scroll view, 360 by 24, whose first item is
//   on its left, and one whose two items fit, on its left too, then where each
//   first item is in the window, as measureInWindow says: x 416 and 175.
export default function RightToLeft() {
  return I18nManager.isRTL ? <Mirrored /> : <ForceRightToLeft />;
}

function ForceRightToLeft() {
  return (
    <View style={styles.screen}>
      <Button
        label="Lay Out Right to Left"
        width={240}
        onPress={() => {
          I18nManager.forceRTL(true);
          DevSettings.reload();
        }}
      />
    </View>
  );
}

function Mirrored() {
  const [focused, setFocused] = useState('none');
  const [items, setItems] = useState(ITEMS);
  const [kept, setKept] = useState(ITEMS);
  const [offset, setOffset] = useState<number | null>(null);
  const [longX, setLongX] = useState<number | null>(null);
  const [shortX, setShortX] = useState<number | null>(null);
  useLogWhenDone('Right-to-left screen: shown', offset != null && longX != null && shortX != null);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        {['One', 'Two', 'Three'].map(label => (
          <Button key={label} label={label} onFocus={() => setFocused(label)} />
        ))}
        <Text style={styles.body}>Focused: {focused}</Text>
      </View>
      <View style={styles.row}>
        <Switch value />
        <Text style={styles.body}>Switch</Text>
      </View>
      <View style={styles.row}>
        <View style={styles.box}>
          <View style={[styles.square, styles.left]} />
          <View style={[styles.square, styles.start]} />
        </View>
        <View style={[styles.sides, styles.leftSide]}>
          <View style={styles.filled} />
        </View>
        <ScrollView style={styles.sides}>
          <View style={styles.filled} />
        </ScrollView>
      </View>
      <View style={styles.lines}>
        <Text style={styles.body}>Aligned auto</Text>
        <Text style={[styles.body, {textAlign: 'left'}]}>Aligned left</Text>
        <Text style={[styles.body, {textAlign: 'right'}]}>Aligned right</Text>
      </View>
      <TextInput style={styles.input} defaultValue="Typed text" />
      <View style={[styles.row, {height: 64}]}>
        <Button label="Add" onPress={() => setItems(current => [...current, current.length + 1])} />
        <ScrollView
          horizontal
          style={styles.horizontal}
          contentContainerStyle={styles.items}
          onScroll={event => setOffset(event.nativeEvent.contentOffset.x)}
          scrollEventThrottle={16}>
          {items.map(item => (
            <View key={item} style={styles.item}>
              <Text style={styles.body}>{item}</Text>
            </View>
          ))}
        </ScrollView>
        <Text style={styles.body}>x: {offset == null ? 'none' : Math.round(offset)}</Text>
      </View>
      <View style={[styles.row, {height: 120}]}>
        <ScrollView style={styles.vertical}>
          {ROWS.map(row => (
            <View key={row} style={styles.verticalRow}>
              <Text style={styles.body}>Row {row}</Text>
            </View>
          ))}
        </ScrollView>
        <Button
          label={`First: ${kept[0]}`}
          onPress={() => setKept(current => [current[0] - 1, ...current])}
        />
        <ScrollView
          horizontal
          style={[styles.horizontal, {width: 200}]}
          contentContainerStyle={styles.items}
          maintainVisibleContentPosition={{minIndexForVisible: 0}}>
          {kept.map(item => (
            <View key={item} style={styles.item}>
              <Text style={styles.body}>{item}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
      <View style={[styles.row, {height: 24}]}>
        <Inverted items={ITEMS} width={360} x={longX} onMeasure={setLongX} />
        <Inverted items={[1, 2]} width={200} x={shortX} onMeasure={setShortX} />
      </View>
    </View>
  );
}

// An inverted horizontal scroll view, then its first item's x in the window.
function Inverted({
  items,
  width,
  x,
  onMeasure,
}: {
  items: number[];
  width: number;
  x: number | null;
  onMeasure: (x: number) => void;
}) {
  const first = useRef<ComponentRef<typeof View>>(null);
  return (
    <>
      <ScrollView
        horizontal
        style={[styles.inverted, {width}]}
        onLayout={() => setTimeout(() => first.current?.measureInWindow(onMeasure), 100)}>
        {items.map((item, index) => (
          <View key={item} ref={index === 0 ? first : null} style={[styles.item, styles.flipped]}>
            <Text style={styles.body}>{item}</Text>
          </View>
        ))}
      </ScrollView>
      <Text style={styles.body}>{x}</Text>
    </>
  );
}

function Button({
  label,
  width = 100,
  onPress,
  onFocus,
}: {
  label: string;
  width?: number;
  onPress?: () => void;
  onFocus?: () => void;
}) {
  return (
    <Pressable onPress={onPress} onFocus={onFocus} style={[styles.button, {width}]}>
      <Text style={styles.body}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, alignItems: 'flex-start', backgroundColor: '#ffffff'},
  row: {flexDirection: 'row', alignItems: 'center', gap: 8, height: 40},
  button: {
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  body: {fontSize: 15, color: '#3d3846'},
  box: {width: 360, height: 40, borderWidth: 1, borderColor: '#9a9996', justifyContent: 'center'},
  square: {width: 24, height: 24},
  left: {position: 'absolute', left: 8, backgroundColor: '#3584e4'},
  start: {marginStart: 48, backgroundColor: '#e66100'},
  sides: {
    width: 160,
    height: 40,
    flexGrow: 0,
    borderRightWidth: 12,
    borderLeftColor: '#3584e4',
    borderRightColor: '#e66100',
  },
  leftSide: {borderLeftWidth: 4},
  filled: {height: 40, backgroundColor: '#deddda'},
  lines: {width: 360, padding: 8, gap: 4, borderWidth: 1, borderColor: '#9a9996'},
  input: {width: 360, height: 40, borderWidth: 1, borderColor: '#9a9996', fontSize: 15},
  horizontal: {width: 360, height: 64, flexGrow: 0, borderWidth: 1, borderColor: '#9a9996'},
  items: {gap: 8},
  item: {width: 72, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f6f5f4'},
  inverted: {height: 24, flexGrow: 0, backgroundColor: '#deddda', transform: [{scaleX: -1}]},
  flipped: {transform: [{scaleX: -1}]},
  vertical: {width: 360, height: 120, flexGrow: 0, borderWidth: 1, borderColor: '#9a9996'},
  verticalRow: {height: 32, justifyContent: 'center', paddingHorizontal: 8},
});
