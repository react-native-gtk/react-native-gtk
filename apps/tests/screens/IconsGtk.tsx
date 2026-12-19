import {Svg} from '@react-native-gtk/gtk/components';
import {EditCopyIcon, LoupeIcon, StarIcon} from '@react-native-gtk/icons';
import {StyleSheet, View} from 'react-native';

const CIRCLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="6" fill="#e01b24"/></svg>';

// Icons in an app without the Adwaita package, in a row from (24, 24): one
// that follows the theme, one in a color, and one in a state; then an SVG
// given as text.
export default function IconsGtk() {
  return (
    <View style={styles.row}>
      <LoupeIcon size={32} />
      <EditCopyIcon size={32} color="#1c71d8" />
      <StarIcon size={32} state="filled" />
      <Svg source={CIRCLE} style={styles.svg} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', gap: 24, padding: 24},
  svg: {width: 32, height: 32},
});
