// A TextInput whose text is nested Texts, each in a style of its own, which
// typing keeps, for the TextInputStyledText and TextInputOwnUndo screens.

import {useRef, type Ref} from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
} from 'react-native';

export type Run = {text: string; style: keyof typeof runStyles};

export type Selection = {start: number; end: number};

export const singleLineRuns: Run[] = [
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

export const multilineRuns: Run[] = [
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

// Runs whose text from `start` to `end` is bold.
export const bolden = (runs: Run[], {start, end}: Selection) => {
  let offset = 0;
  return splitRuns(runs, start, end).map(run => {
    const runStart = offset;
    offset += run.text.length;
    return runStart >= start && runStart < end ? {...run, style: 'bold' as const} : run;
  });
};

const textOf = (runs: Run[]) => runs.map(run => run.text).join('');

// A controlled input whose text is nested Texts, in the styles of `runs`,
// which edits keep. It takes the props of a TextInput.
export function StyledInput({
  runs,
  setRuns,
  multiline = false,
  ...props
}: Omit<TextInputProps, 'children' | 'onChangeText' | 'style'> & {
  runs: Run[];
  setRuns: (update: (runs: Run[]) => Run[]) => void;
  ref?: Ref<TextInputInstance>;
}) {
  // The text the input last had, which edits apply to.
  const text = useRef(textOf(runs));
  text.current = textOf(runs);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      onChangeText={newText => {
        const oldText = text.current;
        text.current = newText;
        setRuns(current => editRuns(current, oldText, newText));
      }}
      style={[styles.input, multiline ? styles.multiline : styles.singleLine]}>
      {runs.map((run, index) => (
        <Text key={index} style={runStyles[run.style]}>
          {run.text}
        </Text>
      ))}
    </TextInput>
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
});
