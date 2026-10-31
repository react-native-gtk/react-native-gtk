import {useEffect, useState} from 'react';
import * as ReactNative from 'react-native';
import {
  Button,
  FlatList,
  KeyboardAvoidingView,
  SafeAreaView,
  SectionList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableHighlight,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Vibration,
  View,
} from 'react-native';

// Which of react-native's exports throw when accessed: their native modules
// are missing, so an app that uses one fails.
function exportsThatThrow(): string[] {
  const exports = ReactNative as unknown as Record<string, unknown>;
  return Object.keys(exports).filter(name => {
    try {
      void exports[name];
      return false;
    } catch {
      return true;
    }
  });
}

// What apps commonly use on every platform, whatever it does on GTK, with no
// errors. Buttons at (24, 24), (24, 72) (disabled) and (24, 120) (colored);
// the first counts its presses in the line at y 168. The list of exports
// that throw is at y 192, and the other components are from y 240.
export default function Components() {
  const [presses, setPresses] = useState(0);
  const [throwing] = useState(exportsThatThrow);
  useEffect(() => {
    StatusBar.setBarStyle('dark-content');
    StatusBar.setHidden(false);
    Vibration.vibrate(1);
    Vibration.cancel();
  }, []);
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.button, {top: 24}]}>
        <Button title="Press me" onPress={() => setPresses(n => n + 1)} />
      </View>
      <View style={[styles.button, {top: 72}]}>
        <Button title="Disabled" disabled onPress={() => {}} />
      </View>
      <View style={[styles.button, {top: 120}]}>
        <Button title="Colored" color="#e01b24" onPress={() => {}} />
      </View>
      <Text style={[styles.line, {top: 168}]}>Presses: {presses}</Text>
      <Text style={[styles.line, {top: 192}]}>
        Throw when accessed: {throwing.join(', ')}
      </Text>
      <View style={styles.others}>
        <SafeAreaView style={styles.box} />
        <KeyboardAvoidingView style={styles.box} behavior="padding" />
        <TouchableOpacity style={styles.box} />
        <TouchableHighlight style={styles.box}>
          <View />
        </TouchableHighlight>
        <TouchableWithoutFeedback>
          <View style={styles.box} />
        </TouchableWithoutFeedback>
        <FlatList
          style={styles.box}
          data={['Flat']}
          keyExtractor={item => item}
          renderItem={({item}) => <Text>{item}</Text>}
        />
        <SectionList
          style={styles.box}
          sections={[{data: ['Section']}]}
          keyExtractor={item => item}
          renderItem={({item}) => <Text>{item}</Text>}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#ffffff'},
  button: {position: 'absolute', left: 24, width: 200},
  line: {position: 'absolute', left: 24, right: 24, fontSize: 14},
  others: {
    position: 'absolute',
    top: 240,
    left: 24,
    right: 24,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  box: {width: 72, height: 48, backgroundColor: '#99c1f1'},
});
