import {
  type AdwaitaTabScreenProps,
  createAdwaitaTabNavigator,
} from '@react-native-gtk/adwaita-navigation';
import {
  NavigationContainer,
  useNavigationState,
} from '@react-navigation/native';
import {createContext, useContext, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A tab navigator of three screens, Inbox, with a badge of 3, Sent and
// Archive. On this 800-pixel window, its view switcher is in the header bar,
// with the tabs at (217, 6), (340, 6) and (463, 6), 120 by 34; with text
// scaled 1.5 times, past libadwaita's 550sp breakpoint, the header bar shows
// the screen's title instead, and a view switcher bar the tabs below the
// screens. Each screen shows the focused route, and the inbox, at (24, 70),
// a 160 by 40 button that keeps the user from switching to the archive, or
// allows it again; the window then shows that it prevented a switch.
// Run with the Adwaita package.
type ParamList = {
  Inbox: undefined;
  Sent: undefined;
  Archive: undefined;
};

const Tab = createAdwaitaTabNavigator<ParamList>();

const Locked = createContext<{
  locked: boolean;
  setLocked: (locked: boolean) => void;
}>({locked: false, setLocked: () => {}});

export default function TabsScreen() {
  const [locked, setLocked] = useState(false);
  const [prevented, setPrevented] = useState(false);
  return (
    <Locked.Provider value={{locked, setLocked}}>
      <NavigationContainer>
        <Tab.Navigator>
          <Tab.Screen
            name="Inbox"
            component={InboxScreen}
            options={{tabBarIconName: 'mail-unread-symbolic', tabBarBadge: 3}}
          />
          <Tab.Screen
            name="Sent"
            component={MailScreen}
            options={{tabBarIconName: 'document-send-symbolic'}}
          />
          <Tab.Screen
            name="Archive"
            component={MailScreen}
            options={{tabBarIconName: 'folder-symbolic'}}
            listeners={{
              tabPress: event => {
                if (locked) {
                  event.preventDefault();
                  setPrevented(true);
                }
              },
            }}
          />
        </Tab.Navigator>
      </NavigationContainer>
      {prevented && (
        <Text style={[styles.text, styles.prevented]}>
          Prevented switching to the archive
        </Text>
      )}
    </Locked.Provider>
  );
}

function InboxScreen(_: AdwaitaTabScreenProps<ParamList, 'Inbox'>) {
  const {locked, setLocked} = useContext(Locked);
  return (
    <View style={styles.content}>
      <Pressable onPress={() => setLocked(!locked)} style={styles.button}>
        <Text style={styles.text}>
          {locked ? 'Allow archive' : 'Lock archive'}
        </Text>
      </Pressable>
      <Focused />
    </View>
  );
}

function MailScreen() {
  return (
    <View style={styles.content}>
      <Focused />
    </View>
  );
}

function Focused() {
  const focused = useNavigationState(
    state => state.routes[state.index].name,
  );
  return <Text style={styles.text}>Focused: {focused}</Text>;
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
  text: {fontSize: 15, color: '#3d3846'},
  prevented: {position: 'absolute', left: 24, bottom: 24},
});
