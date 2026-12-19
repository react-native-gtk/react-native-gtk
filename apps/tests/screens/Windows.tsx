import {AppWindow, useAppWindow, useWindowState} from '@react-native-gtk/gtk';
import {Button} from '@react-native-gtk/widgets';
import {useEffect, useState} from 'react';
import {Alert, AppState, StyleSheet, Text, View, useWindowDimensions} from 'react-native';

// One of the app's windows, Main, or Second, which Open opens at 400 by 360.
// Its name, size and whether it is active at (24, 24), what the app's state
// changed to since it mounted at (24, 52); then a button in each row, 40 high, from (24, 80),
// one every 48: Open, Close, Alert and Press; and how many times Press was
// pressed at (24, 272). It logs `Windows <name>: ` and what happens: mounted,
// unmounted, pressed and the app's state.
export default function Windows({name = 'Main'}: {name?: string}) {
  const window = useAppWindow();
  const {active} = useWindowState();
  const {width, height} = useWindowDimensions();
  const [appState, setAppState] = useState<string[]>([]);
  const [presses, setPresses] = useState(0);
  useEffect(() => {
    console.log(`Windows ${name}: mounted`);
    const subscription = AppState.addEventListener('change', state => {
      console.log(`Windows ${name}: AppState ${state}`);
      setAppState(current => [...current, state]);
    });
    return () => {
      subscription.remove();
      console.log(`Windows ${name}: unmounted`);
    };
  }, [name]);
  const actions: [string, () => void][] = [
    [
      'Open',
      () => {
        AppWindow.open('Windows', {
          initialProps: {name: 'Second'},
          title: 'Second',
          width: 400,
          height: 360,
        });
      },
    ],
    ['Close', window.close],
    ['Alert', () => Alert.alert('Saved', 'The draft is saved.', [{text: 'OK'}])],
    [
      'Press',
      () => {
        console.log(`Windows ${name}: pressed ${presses + 1}`);
        setPresses(presses + 1);
      },
    ],
  ];
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        {name}: {width} x {height}, {active ? 'active' : 'inactive'}
      </Text>
      <Text style={styles.text}>AppState changed to {appState.join(', then ') || 'nothing'}</Text>
      {actions.map(([title, action]) => (
        <View key={title} style={styles.row}>
          <Button title={title} onPress={action} />
        </View>
      ))}
      <Text style={styles.text}>Pressed {presses}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 8, backgroundColor: '#ffffff', alignItems: 'flex-start'},
  row: {height: 40, justifyContent: 'center'},
  text: {height: 20, fontSize: 15, color: '#3d3846'},
});
