import {StyleSheet, Text, View} from 'react-native';
import TestPackage from 'rngtk-test-package';

// What the tests' native package answers, from (24, 24), or that the app
// does not link it.
export default function LinkedPackage() {
  return (
    <View style={styles.screen}>
      {TestPackage != null ? (
        <>
          <Text style={styles.body}>{TestPackage.greet('GTK')}</Text>
          <Text style={styles.body}>
            GTK {TestPackage.getGtkVersion().split('.').slice(0, 2).join('.')}
          </Text>
        </>
      ) : (
        <Text style={styles.body}>The test package is not linked</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16},
  body: {fontSize: 15, color: '#3d3846'},
});
