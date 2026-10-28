import {
  type AdwaitaStackScreenProps,
  createAdwaitaStackNavigator,
} from '@react-native-gtk/adwaita-navigation';
import {
  NavigationContainer,
  useNavigationState,
  usePreventRemove,
} from '@react-navigation/native';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A stack navigator: each screen below a header bar, 46 high, which shows the
// screen's title, from the second screen a 34 by 34 back button at (6, 6),
// and on the first a 96 by 34 box at its end, at (584, 6). Below it, 160 by
// 40 buttons at (24, 70), (24, 134) and (24, 198): the first screen's opens
// note 1; a note's open the next note, go back, and prevent going back, or
// allow it again. Each screen shows the stack's routes, and a note whether
// it prevented going back.
// Run with the Adwaita package.
type ParamList = {
  Home: undefined;
  Note: {id: number};
};

const Stack = createAdwaitaStackNavigator<ParamList>();

export default function StackScreen() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: 'Notes',
            headerRight: () => (
              <View style={styles.headerItem}>
                <Text style={styles.text}>End</Text>
              </View>
            ),
          }}
        />
        <Stack.Screen
          name="Note"
          component={NoteScreen}
          options={({route}) => ({title: `Note ${route.params.id}`})}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function HomeScreen({navigation}: AdwaitaStackScreenProps<ParamList, 'Home'>) {
  return (
    <View style={styles.content}>
      <Button
        label="Open note 1"
        onPress={() => navigation.navigate('Note', {id: 1})}
      />
      <Routes />
    </View>
  );
}

function NoteScreen({
  navigation,
  route,
}: AdwaitaStackScreenProps<ParamList, 'Note'>) {
  const {id} = route.params;
  const [locked, setLocked] = useState(false);
  const [prevented, setPrevented] = useState(false);
  usePreventRemove(locked, () => setPrevented(true));
  return (
    <View style={styles.content}>
      <Button
        label={`Open note ${id + 1}`}
        onPress={() => navigation.push('Note', {id: id + 1})}
      />
      <Button label="Go back" onPress={() => navigation.goBack()} />
      <Button
        label={locked ? 'Allow going back' : 'Prevent going back'}
        onPress={() => setLocked(current => !current)}
      />
      <Routes />
      <Text style={styles.text}>
        Prevented going back: {prevented ? 'yes' : 'no'}
      </Text>
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

function Routes() {
  const routes = useNavigationState(state =>
    state.routes.map(route =>
      route.params != null && 'id' in route.params
        ? `${route.name} ${route.params.id}`
        : route.name,
    ),
  );
  return <Text style={styles.text}>Stack: {routes.join(', ')}</Text>;
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 24, alignItems: 'flex-start'},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  headerItem: {
    width: 96,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
