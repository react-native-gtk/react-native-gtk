import {StyleSheet, Text, View} from 'react-native';

export default function Details() {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        This screen is app/details.tsx: each file in app/ is a screen.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  text: {fontSize: 15, textAlign: 'center'},
});
