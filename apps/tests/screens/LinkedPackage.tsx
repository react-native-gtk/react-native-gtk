import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import TestPackage, {TestButton} from 'rngtk-test-package';

// What the tests' native package shows and answers, or that the app does not
// link it: its TestButton, 160 by 40 at (24, 24), which counts its clicks,
// then its module's answers.
export default function LinkedPackage() {
  const [clicks, setClicks] = useState(0);
  return (
    <View style={styles.screen}>
      {TestPackage != null ? (
        <>
          <TestButton
            label="Native button"
            onClicked={() => setClicks(count => count + 1)}
            style={styles.button}
          />
          <Text style={styles.body}>Clicked {clicks} times</Text>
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
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  button: {width: 160, height: 40},
  body: {fontSize: 15, color: '#3d3846'},
});
