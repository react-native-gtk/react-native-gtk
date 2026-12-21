import {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, TextInput, View, type TextStyle} from 'react-native';

type Run = {text: string; style: keyof typeof runStyles};

const singleLineRuns: Run[] = [
  {text: 'Bold', style: 'bold'},
  {text: ' then ', style: 'plain'},
  {text: 'italic', style: 'italic'},
  {text: ', ', style: 'plain'},
  {text: 'code', style: 'code'},
  {text: ', ', style: 'plain'},
  {text: 'red', style: 'red'},
  {text: ', ', style: 'plain'},
  {text: 'struck', style: 'struck'},
  {text: ' and ', style: 'plain'},
  {text: 'underlined', style: 'underlined'},
];

const multilineRuns: Run[] = [
  ...singleLineRuns,
  {text: '\n', style: 'plain'},
  {text: 'Big', style: 'big'},
];

// The style of the character at `offset`, or of the last, past the end.
const styleAt = (runs: Run[], offset: number) => {
  let end = 0;
  for (const run of runs) {
    end += run.text.length;
    if (offset < end) {
      return run.style;
    }
  }
  return runs.at(-1)?.style ?? 'plain';
};

// Splits each run at `offsets`, so ranges between them can be restyled.
const splitRuns = (runs: Run[], ...offsets: number[]) => {
  let result = runs;
  for (const offset of offsets) {
    let start = 0;
    result = result.flatMap(run => {
      const end = start + run.text.length;
      const pieces =
        offset > start && offset < end
          ? [
              {...run, text: run.text.slice(0, offset - start)},
              {...run, text: run.text.slice(offset - start)},
            ]
          : [run];
      start = end;
      return pieces;
    });
  }
  return result;
};

// The runs after an edit of their text: the inserted text takes the style of
// the text before it, or at the start, after it, as the input itself does.
const editRuns = (runs: Run[], oldText: string, newText: string): Run[] => {
  let prefix = 0;
  while (prefix < oldText.length && oldText[prefix] === newText[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < oldText.length - prefix &&
    suffix < newText.length - prefix &&
    oldText.at(-1 - suffix) === newText.at(-1 - suffix)
  ) {
    suffix++;
  }
  const removedEnd = oldText.length - suffix;
  const inserted = newText.slice(prefix, newText.length - suffix);
  const style = styleAt(runs, prefix > 0 ? prefix - 1 : removedEnd);
  const before: Run[] = [];
  const after: Run[] = [];
  let start = 0;
  for (const run of splitRuns(runs, prefix, removedEnd)) {
    if (start < prefix) {
      before.push(run);
    } else if (start >= removedEnd) {
      after.push(run);
    }
    start += run.text.length;
  }
  return [...before, ...(inserted ? [{text: inserted, style}] : []), ...after];
};

type Selection = {start: number; end: number};

// A controlled input whose text is nested Texts, in the styles of `runs`,
// which edits keep.
function StyledInput({
  runs,
  setRuns,
  onSelectionChange,
  onFocus,
  multiline = false,
  autoFocus = false,
}: {
  runs: Run[];
  setRuns: (update: (runs: Run[]) => Run[]) => void;
  onSelectionChange: (selection: Selection) => void;
  onFocus: () => void;
  multiline?: boolean;
  autoFocus?: boolean;
}) {
  const text = useRef(runs.map(run => run.text).join(''));
  return (
    <TextInput
      autoFocus={autoFocus}
      multiline={multiline}
      onFocus={onFocus}
      onChangeText={newText => {
        const oldText = text.current;
        text.current = newText;
        setRuns(current => editRuns(current, oldText, newText));
      }}
      onSelectionChange={event => onSelectionChange(event.nativeEvent.selection)}
      style={[styles.input, multiline ? styles.multiline : styles.singleLine]}>
      {runs.map((run, index) => (
        <Text key={index} style={runStyles[run.style]}>
          {run.text}
        </Text>
      ))}
    </TextInput>
  );
}

// Runs whose text from `start` to `end` is bold.
const bolden = (runs: Run[], {start, end}: Selection) => {
  let offset = 0;
  return splitRuns(runs, start, end).map(run => {
    const runStart = offset;
    offset += run.text.length;
    return runStart >= start && runStart < end ? {...run, style: 'bold' as const} : run;
  });
};

// A controlled single-line input and a multiline one, whose text is nested
// Texts, each in a style of its own, which typing keeps. Bold bolds the text
// selected in the one with the focus, whose selection shows beside it. Bold
// is at (24, 24), 80 by 40; the single-line input at (24, 80), 388 by 40; the
// multiline one at (24, 136), 388 wide, as tall as its text.
export default function TextInputStyledTextScreen() {
  const [runs, setRuns] = useState({single: singleLineRuns, multi: multilineRuns});
  const [focused, setFocused] = useState<'single' | 'multi'>('single');
  const [selection, setSelection] = useState({start: 0, end: 0});
  const inputProps = (input: 'single' | 'multi') => ({
    runs: runs[input],
    setRuns: (update: (current: Run[]) => Run[]) =>
      setRuns(current => ({...current, [input]: update(current[input])})),
    onSelectionChange: setSelection,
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

const runStyles = StyleSheet.create({
  plain: {},
  bold: {fontWeight: 'bold'},
  italic: {fontStyle: 'italic'},
  code: {fontFamily: 'monospace'},
  red: {color: '#c01c28'},
  struck: {textDecorationLine: 'line-through'},
  underlined: {textDecorationLine: 'underline'},
  big: {fontSize: 28},
} satisfies Record<string, TextStyle>);

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  row: {flexDirection: 'row', gap: 16, alignItems: 'center'},
  input: {
    width: 388,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#c0bfbc',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    fontSize: 15,
    color: '#241f31',
  },
  singleLine: {height: 40},
  multiline: {paddingVertical: 8},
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
