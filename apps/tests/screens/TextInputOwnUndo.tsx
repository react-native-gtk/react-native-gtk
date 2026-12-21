import {Shortcuts} from '@react-native-gtk/gtk';
import {useLayoutEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View, type TextInputInstance} from 'react-native';

import {
  bolden,
  multilineRuns,
  singleLineRuns,
  StyledInput,
  type Run,
  type Selection,
} from '../support/styledRuns';

// What an input shows: its runs, and its selection.
type Step = {runs: Run[]; selection: Selection};

// An input's undo history, which the app keeps.
type History = {past: Step[]; present: Step; future: Step[]; restored: number};

const initialHistory = (runs: Run[]): History => ({
  past: [],
  present: {runs, selection: {start: 0, end: 0}},
  future: [],
  restored: 0,
});

const sameRuns = (a: Run[], b: Run[]) => JSON.stringify(a) === JSON.stringify(b);

// An edit of the present runs, which the past keeps, as it was, selection
// included. One that changes nothing, such as Bold without a selection, is no
// step.
const edit = (history: History, update: (runs: Run[]) => Run[]): History => {
  const runs = update(history.present.runs);
  if (sameRuns(runs, history.present.runs)) {
    return history;
  }
  return {
    ...history,
    past: [...history.past, history.present],
    present: {...history.present, runs},
    future: [],
  };
};

const undo = (history: History): History =>
  history.past.length === 0
    ? history
    : {
        past: history.past.slice(0, -1),
        present: history.past.at(-1)!,
        future: [history.present, ...history.future],
        restored: history.restored + 1,
      };

const redo = (history: History): History =>
  history.future.length === 0
    ? history
    : {
        past: [...history.past, history.present],
        present: history.future[0],
        future: history.future.slice(1),
        restored: history.restored + 1,
      };

// A styled input without an undo history of its own, whose app restores the
// selection of each step it undoes or redoes.
function OwnUndoInput({
  history,
  update,
  onFocus,
  multiline = false,
  autoFocus = false,
}: {
  history: History;
  update: (change: (history: History) => History) => void;
  onFocus: () => void;
  multiline?: boolean;
  autoFocus?: boolean;
}) {
  const input = useRef<TextInputInstance>(null);
  const {present, restored} = history;
  // Restores the selection of a step undone or redone, after its text.
  useLayoutEffect(() => {
    if (restored > 0) {
      input.current?.setSelection(present.selection.start, present.selection.end);
    }
  }, [restored]);
  return (
    <StyledInput
      ref={input}
      autoFocus={autoFocus}
      multiline={multiline}
      undoEnabled={false}
      runs={present.runs}
      setRuns={change => update(current => edit(current, change))}
      onFocus={onFocus}
      onSelectionChange={({nativeEvent: {selection}}) =>
        update(current => ({...current, present: {...current.present, selection}}))
      }
    />
  );
}

// The TextInputStyledText screen's inputs, without undo histories of their
// own: the app keeps them, with each step's styles and selection, which
// Ctrl+Z undoes and Ctrl+Shift+Z redoes, through its shortcuts. Bold bolds
// the text selected in the input with the focus, whose selection shows
// beside it. Bold is at (24, 24), 80 by 40; the single-line input at
// (24, 80), 388 by 40; the multiline one at (24, 136), 388 wide, as tall as
// its text.
export default function TextInputOwnUndoScreen() {
  const [histories, setHistories] = useState({
    single: initialHistory(singleLineRuns),
    multi: initialHistory(multilineRuns),
  });
  const [focused, setFocused] = useState<'single' | 'multi'>('single');
  const updateInput = (input: 'single' | 'multi', change: (history: History) => History) =>
    setHistories(current => ({...current, [input]: change(current[input])}));
  const inputProps = (input: 'single' | 'multi') => ({
    history: histories[input],
    update: (change: (history: History) => History) => updateInput(input, change),
    onFocus: () => setFocused(input),
  });
  const {selection} = histories[focused].present;
  return (
    <Shortcuts
      scope="view"
      shortcuts={{
        '<Control>z': () => updateInput(focused, undo),
        '<Control><Shift>z': () => updateInput(focused, redo),
      }}
      style={styles.screen}>
      <View style={styles.row}>
        <Pressable
          onPress={() =>
            updateInput(focused, current => edit(current, runs => bolden(runs, selection)))
          }
          style={styles.button}>
          <Text style={styles.buttonLabel}>Bold</Text>
        </Pressable>
        <Text style={styles.body}>
          Selection: {selection.start}–{selection.end}
        </Text>
      </View>
      <OwnUndoInput autoFocus {...inputProps('single')} />
      <OwnUndoInput multiline {...inputProps('multi')} />
    </Shortcuts>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, alignItems: 'flex-start'},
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
