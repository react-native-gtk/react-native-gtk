import {StyleSheet, Text, TextInput, View} from 'react-native';

// Boxes 100 by 60 in rows from (24, 24): dashed and dotted borders, outlines,
// gradients, filters on a box with a child, shadowed text, and an
// input with a selection color.
export default function Effects() {
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <View style={[styles.box, styles.dashed]} />
        <View style={[styles.box, styles.dotted]} />
        <View style={[styles.box, styles.dashedRounded]} />
        <View style={[styles.box, styles.dashedSides]} />
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.outline]} />
        <View style={[styles.box, styles.outlineOffset]} />
        <View style={[styles.box, styles.outlineDashed]} />
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.toRight]} />
        <View style={[styles.box, styles.corner]} />
        <View style={[styles.box, styles.stops]} />
        <View style={[styles.box, styles.radial]} />
        <View style={[styles.box, styles.radialAt]} />
      </View>
      <View style={styles.row}>
        {FILTERS.map(filter => (
          <View key={filter} style={[styles.filtered, {filter}]}>
            <View style={styles.child} />
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Text style={styles.shadowed}>Sharp shadow</Text>
        <Text style={[styles.shadowed, styles.blurred]}>Blurred shadow</Text>
      </View>
      <TextInput
        style={styles.input}
        autoFocus
        defaultValue="Selected text"
        selection={{start: 0, end: 8}}
        selectionColor="#f6d32d"
        cursorColor="#e01b24"
        keyboardType="email-address"
        autoCapitalize="none"
        spellCheck={false}
      />
    </View>
  );
}

const FILTERS = [
  'blur(3px)',
  'brightness(1.5)',
  'contrast(0.5)',
  'grayscale(1)',
  'hue-rotate(90deg)',
  'invert(1)',
  'opacity(0.4)',
  'saturate(3)',
  'sepia(1)',
  'drop-shadow(4px 4px 3px #000000)',
] as const;

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 32, backgroundColor: '#ffffff'},
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 24},
  box: {width: 100, height: 60, backgroundColor: '#99c1f1'},
  dashed: {borderWidth: 4, borderStyle: 'dashed', borderColor: '#1c71d8'},
  dotted: {borderWidth: 6, borderStyle: 'dotted', borderColor: '#e01b24'},
  dashedRounded: {
    borderWidth: 3,
    borderRadius: 16,
    borderStyle: 'dashed',
    borderColor: '#26a269',
  },
  dashedSides: {
    borderStyle: 'dashed',
    borderTopWidth: 2,
    borderRightWidth: 4,
    borderBottomWidth: 6,
    borderLeftWidth: 8,
    borderColor: '#9141ac',
  },
  outline: {outlineWidth: 3, outlineColor: '#e66100'},
  outlineOffset: {
    outlineWidth: 2,
    outlineOffset: 4,
    outlineColor: '#26a269',
    borderRadius: 12,
  },
  toRight: {experimental_backgroundImage: 'linear-gradient(90deg, #e01b24, #1c71d8)'},
  corner: {
    borderRadius: 16,
    experimental_backgroundImage: 'linear-gradient(to bottom right, #f6d32d, #26a269)',
  },
  stops: {
    experimental_backgroundImage:
      'linear-gradient(#ffffff, #000000 25%, #e01b24, #ffffff 90%)',
  },
  radial: {experimental_backgroundImage: 'radial-gradient(#ffffff, #1c71d8)'},
  radialAt: {
    experimental_backgroundImage:
      'radial-gradient(circle closest-side at 20% 50%, #e01b24, #ffffff)',
  },
  input: {width: 200, height: 32, fontSize: 16},
  shadowed: {
    fontSize: 24,
    color: '#1c71d8',
    textShadowColor: '#e01b24',
    textShadowOffset: {width: 2, height: 2},
  },
  blurred: {textShadowColor: '#000000', textShadowRadius: 6},
  filtered: {width: 50, height: 50, backgroundColor: '#3584e4'},
  child: {width: 25, height: 25, backgroundColor: '#e01b24'},
  outlineDashed: {
    outlineWidth: 3,
    outlineStyle: 'dashed',
    outlineColor: '#9141ac',
  },
});
