import {useRef, useState, type ReactNode} from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

// Each case is a 100 by 100 view over a gray square where it would be
// untransformed. Cells are at x 40, 200, 360, 520 and 680, and y 40, 200 and
// 360. The last row's two buttons count presses: a diamond (rotated 45
// degrees, centered at 410, 410) and a square scaled to half (centered at 570,
// 410). The last column turns its views' backs to the viewer: one whose
// backface is hidden, with its text, which draws nothing; one whose backface
// is visible, which draws mirrored; and a card, centered at 730, 410, that
// shows its front, with both faces' backfaces hidden, and turns over to show
// its back when pressed, animated with the native driver.
export default function Transforms() {
  const [diamondPresses, setDiamondPresses] = useState(0);
  const [scaledPresses, setScaledPresses] = useState(0);
  const turn = useRef(new Animated.Value(0)).current;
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
      <Cell
        x={680}
        y={40}
        style={[
          styles.centered,
          {backfaceVisibility: 'hidden', transform: [{rotateY: '180deg'}]},
        ]}>
        <Text style={styles.label}>Front</Text>
      </Cell>
      <Cell
        x={680}
        y={200}
        style={[styles.centered, {transform: [{rotateY: '180deg'}]}]}>
        <Text style={styles.label}>Back</Text>
      </Cell>
      <View style={[styles.cell, {left: 680, top: 360}]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() =>
            Animated.timing(turn, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true,
            }).start()
          }>
          <CardFace turn={turn} from="0deg" to="180deg" label="Front" />
          <CardFace
            turn={turn}
            from="180deg"
            to="360deg"
            label="Back"
            style={styles.back}
          />
        </Pressable>
      </View>
      <Text style={[styles.counts]}>
        Diamond: {diamondPresses}, scaled: {scaledPresses}
      </Text>
    </View>
  );
}

type CardFaceProps = {
  turn: Animated.Value;
  from: string;
  to: string;
  label: string;
  style?: StyleProp<ViewStyle>;
};

// A face of a card, turned from `from` to `to` about its vertical axis as
// `turn` goes from 0 to 1.
function CardFace({turn, from, to, label, style}: CardFaceProps) {
  const rotateY = turn.interpolate({inputRange: [0, 1], outputRange: [from, to]});
  return (
    <Animated.View
      style={[
        styles.box,
        styles.centered,
        style,
        {
          backfaceVisibility: 'hidden',
          transform: [{perspective: 400}, {rotateY}],
        },
      ]}>
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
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
  back: {backgroundColor: '#2ec27e'},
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
