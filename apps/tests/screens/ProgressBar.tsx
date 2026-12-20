import {Button, ProgressBar, Text} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// Progress bars, in an 800 by 600 window, from (24, 24) to (776, 32), 16
// apart, each 8 tall: at 0, at a half, full, past full and below 0, which
// show full and empty. Then one with text, "3 of 10 files", above its bar,
// from (24, 144) to (776, 167). Below it, one in a box 240 wide, which it
// fills, at y 183, and one whose style makes it 200 wide, at y 207. Last, a
// button, Advance, from (24, 231) to (121, 265), whose press moves the bar
// beside it on by a quarter, up to 1, with the percentage after it.
export default function ProgressBarScreen() {
  const [progress, setProgress] = useState(0);
  return (
    <View style={styles.screen}>
      <ProgressBar progress={0} accessibilityLabel="Empty" />
      <ProgressBar progress={0.5} accessibilityLabel="Half" />
      <ProgressBar progress={1} accessibilityLabel="Full" />
      <ProgressBar progress={1.5} accessibilityLabel="Past Full" />
      <ProgressBar progress={-1} accessibilityLabel="Below Empty" />
      <ProgressBar progress={0.3} text="3 of 10 files" accessibilityLabel="Copying" />
      <View style={styles.box}>
        <ProgressBar progress={0.75} accessibilityLabel="In a Box" />
      </View>
      <ProgressBar progress={0.25} style={styles.styled} accessibilityLabel="Styled" />
      <View style={styles.row}>
        <Button title="Advance" onPress={() => setProgress(value => Math.min(value + 0.25, 1))} />
        <ProgressBar progress={progress} style={styles.advanced} accessibilityLabel="Advanced" />
        <Text>{`${progress * 100}%`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 16,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  box: {width: 240},
  styled: {width: 200},
  row: {flexDirection: 'row', alignItems: 'center', gap: 16},
  advanced: {flex: 1},
});
