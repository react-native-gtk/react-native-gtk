import {Text} from '@react-native-gtk/adwaita';
import {StyleSheet, View} from 'react-native';

export default function Details() {
  return (
    <View style={styles.screen}>
      <Text variant="body">
        This page is a native libadwaita page. Go back with the header bar's button.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24},
});
