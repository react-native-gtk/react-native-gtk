import {StyleSheet, Text, View} from 'react-native';

// How wide text is when it may be narrower than its container, as a chat's
// bubbles are: text that wraps takes the whole width it may, as on Android
// and iOS, unless its style asks for its longest line's
// (`experimental_textWidthMode: 'longest-line'`). Text that fits on one line
// is as wide as it is in both.
export default function TextWidth() {
  return (
    <View style={styles.screen}>
      <Text style={styles.bubble}>A short message</Text>
      <Text style={styles.bubble}>Shall we meet tomorrow? Unquestionably.</Text>
      <Text style={[styles.bubble, styles.longestLine]}>
        Shall we meet tomorrow? Unquestionably.
      </Text>
      <Text style={[styles.bubble, styles.longestLine, styles.center]}>
        Centered, as wide as its longest line, with lines of different lengths.
      </Text>
      <Text style={[styles.bubble, styles.center]} numberOfLines={1}>
        A single line that is far too long to fit, so it ends with an ellipsis.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12, width: 400, alignItems: 'flex-start'},
  bubble: {
    maxWidth: 260,
    padding: 8,
    borderRadius: 12,
    fontSize: 15,
    color: '#3d3846',
    backgroundColor: '#dce8f7',
  },
  longestLine: {experimental_textWidthMode: 'longest-line'},
  center: {textAlign: 'center'},
});
