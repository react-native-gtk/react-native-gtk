import {StyleSheet, Text, View} from 'react-native';

// Text styles, wrapping, alignment, truncation, inline views, transparent
// spans, baselines and emoji.
export default function TextScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.body}>
        Plain, <Text style={styles.bold}>bold</Text>, <Text style={styles.italic}>italic</Text>,{' '}
        <Text style={styles.colored}>colored</Text>,{' '}
        <Text style={styles.highlighted}>highlighted</Text>,{' '}
        <Text style={styles.underlined}>underlined</Text> and{' '}
        <Text style={styles.struck}>struck</Text> text, wrapping within its container's width.
      </Text>
      <Text style={[styles.body, styles.center]}>Centered</Text>
      <Text style={[styles.body, styles.right]}>Aligned right</Text>
      <Text style={styles.body} numberOfLines={1}>
        A single line that is far too long to fit, so it ends with an ellipsis instead of wrapping
        onto a second line.
      </Text>
      <Text style={styles.body} numberOfLines={2} ellipsizeMode="clip">
        Two lines and no more, cut without an ellipsis: the rest of this sentence does not fit, and
        so it is not drawn at all, however long it goes on.
      </Text>
      <Text style={styles.body}>
        An inline <View style={styles.inlineView} /> view sits on the line.
      </Text>
      <Text style={styles.body}>
        An inline view at the end of a full line moves to the next one,{' '}
        <View style={styles.inlineView} /> as a word would.
      </Text>
      <Text style={styles.body}>
        Hidden: <Text style={styles.transparent}>transparent</Text>,{' '}
        <Text style={styles.faint}>almost transparent</Text>, then visible.
      </Text>
      <View style={styles.baselineRow}>
        <Text style={styles.big}>Big</Text>
        <Text style={styles.body}>on the same baseline</Text>
        <Text style={styles.caps}>spaced caps</Text>
      </View>
      <Text style={styles.tall}>
        Line height 28: a paragraph whose lines are spaced further apart than its font size alone
        would make them.
      </Text>
      <Text style={styles.body}>Emoji, in color, among the words: 👋 🎉 ❤️ 👩🏽‍💻 🇮🇹</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, width: 480},
  body: {fontSize: 15, color: '#3d3846'},
  bold: {fontWeight: 'bold'},
  italic: {fontStyle: 'italic'},
  colored: {color: '#c01c28'},
  highlighted: {backgroundColor: '#f9f06b'},
  underlined: {textDecorationLine: 'underline'},
  struck: {textDecorationLine: 'line-through'},
  transparent: {color: 'transparent'},
  faint: {color: 'rgba(0, 0, 0, 0.001)'},
  center: {textAlign: 'center'},
  right: {textAlign: 'right'},
  inlineView: {
    width: 24,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#3584e4',
  },
  baselineRow: {flexDirection: 'row', alignItems: 'baseline', gap: 8},
  big: {fontSize: 32, fontWeight: '800'},
  caps: {
    fontSize: 12,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: '#9a9996',
  },
  tall: {fontSize: 15, lineHeight: 28, color: '#3d3846'},
});
