import {useMemo, useState} from 'react';
import {PanResponder, StyleSheet, Text, View} from 'react-native';

// A box, 80 by 80 from (24, 24), that follows a drag, through the responder
// system as apps' gestures do. The text at y 500 says how far it has moved.
export default function Drag() {
  const [offset, setOffset] = useState({x: 0, y: 0});
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (_, gesture) => {
          setOffset({x: gesture.dx, y: gesture.dy});
        },
      }),
    [],
  );
  return (
    <View style={styles.screen}>
      <View
        {...responder.panHandlers}
        style={[styles.box, {left: 24 + offset.x, top: 24 + offset.y}]}
      />
      <Text style={styles.text}>
        Moved by {Math.round(offset.x)}, {Math.round(offset.y)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#ffffff'},
  box: {
    position: 'absolute',
    width: 80,
    height: 80,
    backgroundColor: '#3584e4',
  },
  text: {position: 'absolute', left: 24, top: 500, fontSize: 15},
});
