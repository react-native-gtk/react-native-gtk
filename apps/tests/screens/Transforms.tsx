import {useState, type ReactNode} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

// Each case is a 100 by 100 view over a gray square where it would be
// untransformed. Cells are at x 40, 200, 360 and 520, and y 40, 200 and 360.
// The last row's two buttons count presses: a diamond (rotated 45 degrees,
// centered at 410, 410) and a square scaled to half (centered at 570, 410).
export default function Transforms() {
  const [diamondPresses, setDiamondPresses] = useState(0);
  const [scaledPresses, setScaledPresses] = useState(0);
  return (
    <View style={styles.screen}>
      <Cell x={40} y={40} style={{transform: [{rotate: '45deg'}]}} />
      <Cell x={200} y={40} style={{transform: [{scale: 0.5}]}} />
      <Cell
        x={360}
        y={40}
        style={{transform: [{translateX: 20}, {translateY: 20}]}}
      />
      <Cell x={520} y={40} style={{transform: [{skewX: '20deg'}]}} />
      <Cell
        x={40}
        y={200}
        style={{transform: [{translateX: 40}, {rotate: '45deg'}]}}
      />
      <Cell
        x={200}
        y={200}
        style={{transform: [{rotate: '45deg'}, {translateX: 40}]}}
      />
      <Cell
        x={360}
        y={200}
        style={{transformOrigin: 'top left', transform: [{rotate: '20deg'}]}}
      />
      <Cell
        x={520}
        y={200}
        style={{transform: [{perspective: 200}, {rotateY: '50deg'}]}}
      />
      <Cell x={40} y={360} style={{transform: [{translateX: '25%'}]}} />
      <Cell
        x={200}
        y={360}
        style={[styles.centered, {transform: [{rotate: '-15deg'}]}]}>
        <Text style={styles.label}>Text turns</Text>
      </Cell>
      <View style={[styles.cell, {left: 360, top: 360}]}>
        <Pressable
          onPress={() => setDiamondPresses(count => count + 1)}
          style={[styles.box, {transform: [{rotate: '45deg'}]}]}
        />
      </View>
      <View style={[styles.cell, {left: 520, top: 360}]}>
        <Pressable
          onPress={() => setScaledPresses(count => count + 1)}
          style={[styles.box, {transform: [{scale: 0.5}]}]}
        />
      </View>
      <Text style={[styles.counts]}>
        Diamond: {diamondPresses}, scaled: {scaledPresses}
      </Text>
    </View>
  );
}

type CellProps = {
  x: number;
  y: number;
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
};

function Cell({x, y, style, children}: CellProps) {
  return (
    <View style={[styles.cell, {left: x, top: y}]}>
      <View style={[styles.box, style]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  cell: {
    position: 'absolute',
    width: 100,
    height: 100,
    backgroundColor: '#deddda',
  },
  box: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#3584e4',
    borderTopWidth: 8,
    borderTopColor: '#e01b24',
  },
  centered: {alignItems: 'center', justifyContent: 'center'},
  label: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  counts: {
    position: 'absolute',
    left: 40,
    top: 500,
    fontSize: 15,
    color: '#3d3846',
  },
});
