import {StyleSheet, Text, View} from 'react-native';

// Box shadows: blur, offset, spread, several on one view, inset ones inside
// the border, clipping by a parent, opacity, and content over an inset
// shadow. Boxes are 112 by 112, 168 apart, from (40, 40).
export default function Shadows() {
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <View style={[styles.box, styles.soft]} />
        <View style={[styles.box, styles.hard]} />
        <View style={[styles.box, styles.ring]} />
        <View style={[styles.box, styles.multiple]} />
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.inset]} />
        <View style={[styles.box, styles.insetInsideBorder]} />
        <View style={[styles.box, styles.objectForm]} />
        <View style={[styles.box, styles.clipping]}>
          <View style={styles.clippedChild} />
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.translucent]} />
        <View style={[styles.box, styles.withText]}>
          <Text style={styles.label}>Above the shadow</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 40, gap: 56},
  row: {flexDirection: 'row', gap: 56},
  box: {width: 112, height: 112, backgroundColor: '#ffffff'},
  soft: {borderRadius: 16, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)'},
  hard: {backgroundColor: '#f6d32d', boxShadow: '8px 8px 0 #241f31'},
  ring: {borderRadius: 56, boxShadow: '0 0 0 6px #3584e4'},
  multiple: {
    borderRadius: 12,
    boxShadow: '0 0 0 3px #e01b24, 0 10px 20px rgba(0, 0, 0, 0.35)',
  },
  inset: {
    backgroundColor: '#deddda',
    borderRadius: 16,
    boxShadow: 'inset 0 4px 10px rgba(0, 0, 0, 0.5)',
  },
  insetInsideBorder: {
    borderWidth: 6,
    borderColor: '#9141ac',
    borderRadius: 16,
    boxShadow: '#f5c211 0 0 0 8px inset',
  },
  objectForm: {
    borderRadius: 8,
    boxShadow: [{offsetX: -6, offsetY: -6, blurRadius: 12, color: '#33d17a'}],
  },
  clipping: {
    backgroundColor: '#f6f5f4',
    borderRadius: 16,
    overflow: 'hidden',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.4)',
  },
  clippedChild: {
    position: 'absolute',
    left: 28,
    top: 28,
    width: 56,
    height: 56,
    backgroundColor: '#3584e4',
    boxShadow: '0 0 0 40px #e66100',
  },
  translucent: {
    backgroundColor: '#3584e4',
    opacity: 0.5,
    boxShadow: '0 8px 0 #1a5fb4',
  },
  withText: {
    padding: 12,
    justifyContent: 'center',
    backgroundColor: '#f6f5f4',
    boxShadow: 'inset 0 0 24px #c01c28',
  },
  label: {fontSize: 15, fontWeight: '600', color: '#241f31'},
});
