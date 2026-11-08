import {useEffect, useState} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// What Linking answers for a scheme no app handles, so the answers are the
// same on every machine, and for openSettings and getInitialURL. Logs
// "Linking: done" once all four have answered.
const URL = 'rngtk-test-unknown:example';

export default function LinkingScreen() {
  const [answers, setAnswers] = useState<string[]>([]);
  useLogWhenDone('Linking: done', answers.length === 4);
  useEffect(() => {
    const answer = (line: string) => setAnswers(current => [...current, line]);
    (async () => {
      answer(`canOpenURL: ${String(await Linking.canOpenURL(URL))}`);
      await Linking.openURL(URL).then(
        () => answer('openURL: opened'),
        () => answer('openURL: rejected'),
      );
      await Linking.openSettings().then(
        () => answer('openSettings: opened'),
        (error: Error) => answer(`openSettings: ${error.message}`),
      );
      answer(`getInitialURL: ${String(await Linking.getInitialURL())}`);
    })();
  }, []);
  return (
    <View style={styles.screen}>
      {answers.map(line => (
        <Text key={line} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
