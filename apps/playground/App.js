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
  label: {
    fontSize: 18,
  },
});
