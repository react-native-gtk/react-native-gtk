import {useState} from 'react';
import {Platform, Pressable, StyleSheet, Text, View} from 'react-native';

const COLORS = ['#e01b24', '#33d17a', '#3584e4'];

export default function App() {
  const [pressCount, setPressCount] = useState(0);

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {COLORS.map(color => (
          <View key={color} style={[styles.box, {backgroundColor: color}]} />
        ))}
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.bordered]} />
        <View style={[styles.box, styles.leaf]} />
        <View style={[styles.box, styles.clipped]}>
          <View style={styles.overflowingChild} />
        </View>
        <View style={[styles.box, styles.translucent]} />
      </View>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Running on {Platform.OS}</Text>
        <Pressable
          onPress={() => setPressCount(count => count + 1)}
          style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>Pressed {pressCount} times</Text>
        </Pressable>
      </View>
      <View style={styles.card}>
        <Text style={styles.body}>
          Plain, <Text style={styles.bold}>bold</Text>,{' '}
          <Text style={styles.italic}>italic</Text>,{' '}
          <Text style={styles.colored}>colored</Text>,{' '}
          <Text style={styles.underlined}>underlined</Text> and{' '}
          <Text style={styles.struck}>struck</Text> text, wrapping inside the
          card's padding and border.
        </Text>
        <Text style={styles.body} numberOfLines={1}>
          A single line that is far too long to fit, so it ends with an
          ellipsis instead of wrapping onto a second line.
        </Text>
        <Text style={styles.body}>
          An inline <View style={styles.inlineView} /> view sits on the line.
        </Text>
        <View style={styles.baselineRow}>
          <Text style={styles.big}>Big</Text>
          <Text style={styles.body}>on the same baseline</Text>
          <Text style={styles.caps}>spaced caps</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  box: {
    width: 96,
    height: 96,
    borderRadius: 12,
  },
  bordered: {
    backgroundColor: '#f6f5f4',
    borderWidth: 4,
    borderColor: '#9141ac',
    borderTopColor: '#e66100',
  },
  leaf: {
    backgroundColor: '#f5c211',
    borderRadius: 0,
    borderTopLeftRadius: 48,
    borderBottomRightRadius: 48,
  },
  clipped: {
    backgroundColor: '#deddda',
    borderRadius: 48,
    overflow: 'hidden',
  },
  overflowingChild: {
    position: 'absolute',
    left: 48,
    top: 48,
    width: 96,
    height: 96,
    backgroundColor: '#2ec27e',
  },
  translucent: {
    backgroundColor: '#3584e4',
    opacity: 0.4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  label: {
    fontSize: 18,
  },
  button: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#3584e4',
  },
  buttonPressed: {
    backgroundColor: '#1a5fb4',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  card: {
    width: 420,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#deddda',
    borderRadius: 12,
    backgroundColor: '#fafafa',
  },
  body: {
    fontSize: 15,
    color: '#3d3846',
  },
  bold: {
    fontWeight: 'bold',
  },
  italic: {
    fontStyle: 'italic',
  },
  colored: {
    color: '#c01c28',
  },
  underlined: {
    textDecorationLine: 'underline',
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  inlineView: {
    width: 24,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#3584e4',
  },
  baselineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  big: {
    fontSize: 32,
    fontWeight: '800',
  },
  caps: {
    fontSize: 12,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: '#9a9996',
  },
});
