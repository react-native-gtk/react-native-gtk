import {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const ROWS = Array.from({length: 20}, (_, index) => index + 1);
const TRAVEL = 160;
const DURATION = 300;

// Animations with the native driver, which have ended by the screenshot.
//
// On the left, at x = 24, rows 48 high at y = 24, 88, 152, 216, 280 and 344,
// each with a box 48 by 48 that starts at the row's left:
// - timing: the box moves 160 to the right as it turns opaque, then, when the
//   animation ends, React gives it a border, which keeps it where it moved;
// - spring: the box grows from a quarter of its size as it moves 160;
// - color: the box turns from red to green;
// - sequence: the box moves 160, then turns by 45 degrees;
// - press: the button, 112 by 48 at (24, 280), turns the box at (152, 280)
//   by 45 degrees;
// - layout: the box widens from 48 to 152, which pushes the green box after
//   it, at (80, 344), 104 to the right.
// Below them, at y = 408, whether the native module is there.
// Logs "Animations: started ones ended" once the five that start with the
// screen have, and "Animations: press ended" once the press's has.
//
// On the right, at x = 400: a button, 200 by 40 at (400, 24), that scrolls the
// list below it, 360 by 200 at (400, 80), to 160, which moves the box below
// the list, at (400, 296), 312 to the right as the list scrolls.
export default function Animations() {
  const timing = useRef(new Animated.Value(0)).current;
  const spring = useRef(new Animated.Value(0)).current;
  const color = useRef(new Animated.Value(0)).current;
  const sequenceMove = useRef(new Animated.Value(0)).current;
  const sequenceTurn = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const layout = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const [timingFinished, setTimingFinished] = useState(false);
  const [sequenceFinished, setSequenceFinished] = useState(false);
  const [startedEnded, setStartedEnded] = useState(0);
  const [pressEnded, setPressEnded] = useState(false);
  const ended = () => setStartedEnded(count => count + 1);
  useLogWhenDone('Animations: started ones ended', startedEnded === 5);
  useLogWhenDone('Animations: press ended', pressEnded);

  useEffect(() => {
    const config = {duration: DURATION, useNativeDriver: true};
    Animated.timing(timing, {toValue: 1, ...config}).start(({finished}) => {
      setTimingFinished(finished);
      ended();
    });
    Animated.spring(spring, {toValue: 1, useNativeDriver: true}).start(ended);
    Animated.timing(color, {toValue: 1, ...config}).start(ended);
    Animated.sequence([
      Animated.timing(sequenceMove, {toValue: 1, ...config}),
      Animated.timing(sequenceTurn, {toValue: 1, ...config}),
    ]).start(({finished}) => {
      setSequenceFinished(finished);
      ended();
    });
    Animated.timing(layout, {toValue: 1, ...config}).start(ended);
  }, [timing, spring, color, sequenceMove, sequenceTurn, layout]);

  const moved = (value: Animated.Value) =>
    value.interpolate({inputRange: [0, 1], outputRange: [0, TRAVEL]});
  const turned = (value: Animated.Value) =>
    value.interpolate({inputRange: [0, 1], outputRange: ['0deg', '45deg']});

  return (
    <View style={styles.screen}>
      <View style={styles.column}>
        <View style={styles.row}>
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.box,
                timingFinished && styles.finished,
                {
                  opacity: timing.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.25, 1],
                  }),
                  transform: [{translateX: moved(timing)}],
                },
              ]}
            />
          </View>
          <Text style={styles.body}>{timingFinished ? 'Timing ended' : 'Timing'}</Text>
        </View>
        <View style={styles.row}>
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.box,
                {
                  transform: [
                    {translateX: moved(spring)},
                    {
                      scale: spring.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.25, 1],
                      }),
                    },
                  ],
                },
              ]}
            />
          </View>
          <Text style={styles.body}>Spring</Text>
        </View>
        <View style={styles.row}>
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.box,
                {
                  backgroundColor: color.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['#e01b24', '#33d17a'],
                  }),
                },
              ]}
            />
          </View>
          <Text style={styles.body}>Color</Text>
        </View>
        <View style={styles.row}>
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.box,
                {
                  transform: [{translateX: moved(sequenceMove)}, {rotate: turned(sequenceTurn)}],
                },
              ]}
            />
          </View>
          <Text style={styles.body}>{sequenceFinished ? 'Sequence ended' : 'Sequence'}</Text>
        </View>
        <View style={styles.row}>
          <Pressable
            onPress={() =>
              Animated.timing(press, {
                toValue: 1,
                duration: DURATION,
                useNativeDriver: true,
              }).start(() => setPressEnded(true))
            }
            style={styles.button}>
            <Text style={styles.buttonLabel}>Turn</Text>
          </Pressable>
          <Animated.View style={[styles.box, {transform: [{rotate: turned(press)}]}]} />
        </View>
        <View style={styles.row}>
          <View style={[styles.track, styles.layoutTrack]}>
            <Animated.View
              style={[
                styles.box,
                {width: layout.interpolate({inputRange: [0, 1], outputRange: [48, 152]})},
              ]}
            />
            <View style={[styles.box, styles.pushed]} />
          </View>
          <Text style={styles.body}>Layout</Text>
        </View>
        <Text style={styles.body}>
          Native module:{' '}
          {TurboModuleRegistry.get('NativeAnimatedModule') != null ? 'available' : 'missing'}
        </Text>
      </View>
      <View style={styles.rightColumn}>
        <Pressable
          onPress={() => scrollViewRef.current?.scrollTo({y: TRAVEL, animated: false})}
          style={[styles.button, styles.wideButton]}>
          <Text style={styles.buttonLabel}>Scroll to 160</Text>
        </Pressable>
        <Animated.ScrollView
          ref={scrollViewRef}
          style={styles.list}
          onScroll={Animated.event([{nativeEvent: {contentOffset: {y: scrollY}}}], {
            useNativeDriver: true,
          })}
          scrollEventThrottle={16}>
          {ROWS.map(row => (
            <View key={row} style={styles.listRow}>
              <Text style={styles.body}>Row {row}</Text>
            </View>
          ))}
        </Animated.ScrollView>
        <View style={styles.scrollTrack}>
          <Animated.View
            style={[
              styles.box,
              {
                transform: [
                  {
                    translateX: scrollY.interpolate({
                      inputRange: [0, TRAVEL],
                      outputRange: [0, 312],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, flexDirection: 'row', padding: 24, gap: 32},
  column: {width: 344, gap: 16},
  rightColumn: {width: 360, gap: 16},
  row: {height: 48, flexDirection: 'row', alignItems: 'center', gap: 16},
  track: {width: 208, height: 48},
  box: {width: 48, height: 48, borderRadius: 8, backgroundColor: '#3584e4'},
  finished: {borderWidth: 4, borderColor: '#241f31'},
  layoutTrack: {flexDirection: 'row', gap: 8},
  pushed: {backgroundColor: '#33d17a'},
  button: {
    width: 112,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wideButton: {width: 200, height: 40},
  buttonLabel: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  list: {
    width: 360,
    height: 200,
    flexGrow: 0,
    borderWidth: 1,
    borderColor: '#deddda',
    borderRadius: 12,
  },
  listRow: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0efee',
  },
  scrollTrack: {width: 360, height: 48},
  body: {fontSize: 15, color: '#3d3846'},
});
