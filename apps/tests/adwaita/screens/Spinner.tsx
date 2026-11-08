import {Spinner, Text} from '@react-native-gtk/adwaita';
import {PlatformColor, StyleSheet, View} from 'react-native';

// Spinners in a row from (24, 24), centered on a line 98 high, 24 apart, each
// in a frame outlined 1 pixel outside it: one without a size, which is
// libadwaita's 16 pixels, at (41, 65), then 32, 64 and 96 pixels across, at
// (99, 57), (157, 41) and (247, 25), the last drawn at libadwaita's largest,
// 64, in its middle. Their sizes are below them. The spinners turn whatever
// the desktop's settings, so the scenarios leave what is inside the outlines
// out.
export default function SpinnerScreen() {
  return (
    <View style={styles.screen}>
      {[undefined, 32, 64, 96].map(size => (
        <View key={size ?? 'default'} style={styles.item}>
          <View style={styles.cell}>
            <View style={styles.outline}>
              <Spinner style={size != null && {width: size, height: size}} />
            </View>
          </View>
          <Text dimmed>{size ?? 'Default'}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 24,
    gap: 24,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  item: {alignItems: 'center', gap: 12},
  cell: {height: 98, justifyContent: 'center'},
  outline: {borderWidth: 1, borderColor: PlatformColor('accent-color')},
});
