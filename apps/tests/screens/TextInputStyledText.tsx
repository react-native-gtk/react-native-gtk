import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {
  bolden,
  multilineRuns,
  singleLineRuns,
  StyledInput,
  type Run,
  type Selection,
} from '../support/styledRuns';

// A controlled single-line input and a multiline one, whose text is nested
// Texts, each in a style of its own, which typing keeps. Bold bolds the text
// selected in the one with the focus, whose selection shows beside it. Bold
// is at (24, 24), 80 by 40; the single-line input at (24, 80), 388 by 40; the
// multiline one at (24, 136), 388 wide, as tall as its text.
export default function TextInputStyledTextScreen() {
  const [runs, setRuns] = useState({single: singleLineRuns, multi: multilineRuns});
  const [focused, setFocused] = useState<'single' | 'multi'>('single');
  const [selection, setSelection] = useState<Selection>({start: 0, end: 0});
  const inputProps = (input: 'single' | 'multi') => ({
    runs: runs[input],
    setRuns: (update: (current: Run[]) => Run[]) =>
      setRuns(current => ({...current, [input]: update(current[input])})),
    onSelectionChange: (event: {nativeEvent: {selection: Selection}}) =>
      setSelection(event.nativeEvent.selection),
    onFocus: () => setFocused(input),
  });
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <Pressable
          onPress={() =>
            setRuns(current => ({...current, [focused]: bolden(current[focused], selection)}))
          }
          style={styles.button}>
          <Text style={styles.buttonLabel}>Bold</Text>
        </Pressable>
        <Text style={styles.body}>
          Selection: {selection.start}–{selection.end}
        </Text>
      </View>
      <StyledInput autoFocus {...inputProps('single')} />
      <StyledInput multiline {...inputProps('multi')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  row: {flexDirection: 'row', gap: 16, alignItems: 'center'},
  button: {
    width: 80,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  body: {fontSize: 15, color: '#3d3846'},
});
