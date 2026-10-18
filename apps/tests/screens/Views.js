import {StyleSheet, View} from 'react-native';

// Backgrounds, borders, corner radii, clipping and opacity.
export default function Views() {
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <View style={[styles.box, styles.plain]} />
        <View style={[styles.box, styles.bordered]} />
        <View style={[styles.box, styles.sides]} />
        <View style={[styles.box, styles.rounded]} />
      </View>
      <View style={styles.row}>
        <View style={[styles.box, styles.leaf]} />
        <View style={[styles.box, styles.circle]}>
          <View style={styles.overflowing} />
        </View>
        <View style={[styles.box, styles.unclipped]}>
          <View style={styles.overflowing} />
        </View>
        <View style={[styles.box, styles.translucent]}>
          <View style={styles.inner} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 48},
  row: {flexDirection: 'row', gap: 48},
  box: {width: 120, height: 120},
  plain: {backgroundColor: '#3584e4'},
  bordered: {backgroundColor: '#f6f5f4', borderWidth: 6, borderColor: '#9141ac'},
  sides: {
    borderTopWidth: 2,
    borderRightWidth: 8,
    borderBottomWidth: 14,
    borderLeftWidth: 20,
    borderTopColor: '#e01b24',
    borderRightColor: '#33d17a',
    borderBottomColor: '#3584e4',
    borderLeftColor: '#f5c211',
  },
  rounded: {
    backgroundColor: '#f5c211',
    borderRadius: 24,
    borderWidth: 4,
    borderColor: '#986a44',
  },
  leaf: {
    backgroundColor: '#2ec27e',
    borderTopLeftRadius: 60,
    borderBottomRightRadius: 60,
  },
  circle: {backgroundColor: '#deddda', borderRadius: 60, overflow: 'hidden'},
  unclipped: {backgroundColor: '#deddda'},
  overflowing: {
    position: 'absolute',
    left: 60,
    top: 60,
    width: 100,
    height: 100,
    backgroundColor: '#e66100',
  },
  translucent: {backgroundColor: '#3584e4', opacity: 0.4, padding: 30},
  inner: {flex: 1, backgroundColor: '#241f31'},
});
