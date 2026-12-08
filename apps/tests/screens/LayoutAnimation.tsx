import {useState} from 'react';
import {LayoutAnimation, Pressable, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const START = 24;
const END = 520;

// LayoutAnimation, on React Native's driver: what the next commit changes
// moves from where it was, and what it adds fades in.
//
// The buttons, 160 by 40: at (24, 24), "Move slowly" moves the blue box, 48
// by 48 at (24, 96), to (520, 96) over 30 seconds, linearly; at (200, 24),
// "Move" moves it there over 300 ms, adds the green box, 48 by 48 at
// (24, 160), which fades in, and shows "Ended" at (24, 232) once the
// animation ends, which it logs as "LayoutAnimation: ended".
export default function LayoutAnimationScreen() {
  const [moved, setMoved] = useState(false);
  const [added, setAdded] = useState(false);
  const [ended, setEnded] = useState(false);
  useLogWhenDone('LayoutAnimation: ended', ended);

  const moveSlowly = () => {
    LayoutAnimation.configureNext({duration: 30000, update: {type: 'linear'}});
    setMoved(true);
  };
  const move = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(300, 'easeInEaseOut', 'opacity'), () =>
      setEnded(true),
    );
    setMoved(true);
    setAdded(true);
  };

  return (
    <View style={styles.screen}>
      <Pressable onPress={moveSlowly} style={[styles.button, {left: 24}]}>
        <Text style={styles.label}>Move slowly</Text>
      </Pressable>
      <Pressable onPress={move} style={[styles.button, {left: 200}]}>
        <Text style={styles.label}>Move</Text>
      </Pressable>
      <View style={[styles.box, styles.moving, {left: moved ? END : START}]} />
      {added ? <View style={[styles.box, styles.added]} /> : null}
      {ended ? <Text style={styles.ended}>Ended</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#ffffff'},
  button: {
    position: 'absolute',
    top: 24,
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#deddda',
  },
  label: {fontSize: 16, color: '#000000'},
  box: {position: 'absolute', width: 48, height: 48},
  moving: {top: 96, backgroundColor: '#3584e4'},
  added: {left: 24, top: 160, backgroundColor: '#2ec27e'},
  ended: {position: 'absolute', left: 24, top: 232, fontSize: 16, color: '#000000'},
});
