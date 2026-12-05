import {useEffect, useState} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';

// What Linking answers for a scheme no app handles, so the answers are the
// same on every machine, and for openSettings and getInitialURL, the URL the
// app launched with, in lines from (24, 24), 30 apart. Then each url event,
// for the other files and URLs the app is opened with. Once all four have
// answered, and with each url event, logs "Linking: <N> opened".
const URL = 'rngtk-test-unknown:example';

export default function LinkingScreen() {
  const [answers, setAnswers] = useState<string[]>([]);
  const [opened, setOpened] = useState<string[]>([]);
  const done = answers.length === 4;
  useEffect(() => {
    if (done) {
      console.log(`Linking: ${opened.length} opened`);
    }
  }, [done, opened.length]);
  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({url}) =>
      setOpened(current => [...current, url]),
    );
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
    return () => subscription.remove();
  }, []);
  return (
    <View style={styles.screen}>
      {answers.map(line => (
        <Text key={line} style={styles.text}>
          {line}
        </Text>
      ))}
      {opened.map((url, index) => (
        <Text key={index} style={styles.text}>
          url: {url}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
