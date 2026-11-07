import {useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';

// A multiline input that grows with its text, as a chat's composer does, up to
// 120 high, 300 wide at (24, 24), with a placeholder, and a single-line one,
// 300 by 40 at (24, 160). The content sizes each reports are listed from
// y 216, the multiline input's first.
export default function TextInputContentSize() {
  const [multiline, setMultiline] = useState<string[]>([]);
  const [singleLine, setSingleLine] = useState<string[]>([]);
  const record =
    (set: (update: (current: string[]) => string[]) => void) =>
    (event: {nativeEvent: {contentSize: {width: number; height: number}}}) => {
      const {width, height} = event.nativeEvent.contentSize;
      set(current => [...current, `${Math.round(width)} x ${Math.round(height)}`]);
    };
  return (
    <View style={styles.screen}>
      <TextInput
        multiline
        placeholder="Write a message"
        onContentSizeChange={record(setMultiline)}
        style={[styles.input, styles.multiline]}
      />
      <TextInput
        placeholder="Name"
        onContentSizeChange={record(setSingleLine)}
        style={[styles.input, styles.singleLine]}
      />
      <View style={styles.log}>
        <Text style={styles.body}>Multiline: {multiline.join(', ') || 'none'}</Text>
        <Text style={styles.body}>Single line: {singleLine.join(', ') || 'none'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  input: {
    position: 'absolute',
    left: 24,
    width: 300,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#9a9996',
    fontSize: 15,
    color: '#3d3846',
  },
  multiline: {top: 24, maxHeight: 120},
  singleLine: {top: 160, height: 40},
  log: {position: 'absolute', left: 24, right: 24, top: 216, gap: 4},
  body: {fontSize: 13, color: '#3d3846'},
});
