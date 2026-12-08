import {useEffect, useState} from 'react';
import * as ReactNative from 'react-native';
import {
  FlatList,
  KeyboardAvoidingView,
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

import {useLogWhenDone} from '../support/useLogWhenDone';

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
// errors: the list of exports that throw at (24, 24), and the components
// below it, from y 72.
export default function Components() {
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
      <Text style={styles.line}>Throw when accessed: {throwing.join(', ')}</Text>
      <View style={styles.others}>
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
  line: {position: 'absolute', top: 24, left: 24, right: 24, fontSize: 14},
  others: {
    position: 'absolute',
    top: 72,
    left: 24,
    right: 24,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  box: {width: 72, height: 48, backgroundColor: '#99c1f1'},
});
