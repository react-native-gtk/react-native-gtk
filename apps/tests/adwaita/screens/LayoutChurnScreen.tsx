import {
  NavigationPage,
  NavigationView,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {type ReactNode, useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

// How much GTK and React Native have to agree on at once: six toolbar views,
// each in a navigation view's page in the one before, so that GTK sizes twelve
// views inside one another, each with a bottom bar 10 high, whose colors go from
// dark to light. JavaScript commits as fast as it can for the first 5 seconds,
// adding and removing rows beside the nesting, which change its size, and
// inside it, while the window resizes. It then settles, with one row 20 high
// above the nesting and two in it, and the size it lays the innermost view out
// at below them. The window has a resize every half second, and the scenario
// fails if anything is laid out or mounted while GTK allocates.
// Run with the Adwaita package.
const NESTING = 6;
const CHURN_MS = 5000;

function Nested({depth, children}: {depth: number; children: ReactNode}) {
  if (depth === 0) {
    return <>{children}</>;
  }
  return (
    <NavigationView>
      <NavigationPage title={`Page ${depth}`}>
        <ToolbarView
          bottomBar={
            <View
              style={[styles.bar, {backgroundColor: BAR_COLORS[depth - 1]}]}
            />
          }>
          <View style={styles.fill}>
            <Nested depth={depth - 1}>{children}</Nested>
          </View>
        </ToolbarView>
      </NavigationPage>
    </NavigationView>
  );
}

const BAR_COLORS = [
  '#f6f5f4',
  '#deddda',
  '#c0bfbc',
  '#9a9996',
  '#77767b',
  '#5e5c64',
];

export default function LayoutChurnScreen() {
  const [tick, setTick] = useState(0);
  const [size, setSize] = useState('none');
  useEffect(() => {
    const start = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      if (Date.now() - start >= CHURN_MS) {
        // Ends on a tick that shows what the screen's comment says.
        setTick(0);
        return;
      }
      setTick(current => current + 1);
      timer = setTimeout(next, 0);
    };
    next();
    return () => clearTimeout(timer);
  }, []);
  const rows = (count: number, color: string) =>
    Array.from({length: count}, (_, index) => (
      <View key={index} style={[styles.row, {backgroundColor: color}]} />
    ));
  return (
    <View style={styles.fill}>
      {rows(1 + (tick % 4), '#62a0ea')}
      <View style={styles.fill}>
        <Nested depth={NESTING}>
          <View
            style={styles.content}
            onLayout={event => {
              const {width, height} = event.nativeEvent.layout;
              setSize(`${width} by ${height}`);
            }}>
            {rows(2 + (tick % 3), '#8ff0a4')}
            <Text style={styles.text}>Laid out at {size}</Text>
          </View>
        </Nested>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  bar: {height: 10},
  row: {height: 20},
  content: {flex: 1},
  text: {fontSize: 15, color: '#3d3846'},
});
