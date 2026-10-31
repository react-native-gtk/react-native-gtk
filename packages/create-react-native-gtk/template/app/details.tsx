import {StyleSheet, Text, useColorScheme, View} from 'react-native';

export default function Details() {
  const color = useColorScheme() === 'dark' ? '#ffffff' : '#000000';
  return (
    <View style={styles.screen}>
      <Text style={[styles.body, {color}]}>
        This page is a native libadwaita page. Go back with the header bar's
        button.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24},
  body: {fontSize: 15},
});
