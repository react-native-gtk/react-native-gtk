import {Slot} from '@react-native-gtk/router';
import {StyleSheet, Text, View} from 'react-native';

// What the layout shows above its page: a line 40 high, below the header bar.
export default function SlotLayout() {
  return (
    <View style={styles.layout}>
      <Text style={styles.line}>The slot's layout</Text>
      <Slot />
    </View>
  );
}

const styles = StyleSheet.create({
  layout: {flex: 1},
  line: {height: 40, fontSize: 15, color: '#3d3846', backgroundColor: '#f6d32d'},
});
