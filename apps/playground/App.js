import {Platform, StyleSheet, Text, View} from 'react-native';

const COLORS = ['#e01b24', '#33d17a', '#3584e4'];

export default function App() {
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
      <Text style={styles.label}>Running on {Platform.OS}</Text>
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
  label: {
    fontSize: 18,
  },
});
