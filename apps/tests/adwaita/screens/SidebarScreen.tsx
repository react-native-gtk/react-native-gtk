import {
  type AdwaitaSidebarScreenProps,
  createAdwaitaSidebarNavigator,
} from '@react-native-gtk/adwaita-navigation';
import {
  NavigationContainer,
  useNavigationState,
} from '@react-navigation/native';
import {createContext, useContext, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A sidebar navigator of four screens: Inbox, with a badge of 3, and Sent,
// then a Folders section with Archive and Spam. Each screen shows the
// focused route, and the inbox a 160 by 40 button that keeps the user from
// picking the archive, or allows it again; the window then shows that it
// prevented a pick. Coordinates are in run.mts' scenarios, as the layout
// follows the window's width. Run with the Adwaita package.
type ParamList = {
  Inbox: undefined;
  Sent: undefined;
  Archive: undefined;
  Spam: undefined;
};

const Sidebar = createAdwaitaSidebarNavigator<ParamList>();

const Locked = createContext<{
  locked: boolean;
  setLocked: (locked: boolean) => void;
}>({locked: false, setLocked: () => {}});

export default function SidebarScreen() {
  const [locked, setLocked] = useState(false);
  const [prevented, setPrevented] = useState(false);
  return (
    <Locked.Provider value={{locked, setLocked}}>
      <NavigationContainer>
        <Sidebar.Navigator sidebarTitle="Mail">
          <Sidebar.Screen
            name="Inbox"
            component={InboxScreen}
            options={{sidebarIconName: 'mail-unread-symbolic', sidebarBadge: 3}}
          />
          <Sidebar.Screen
            name="Sent"
            component={MailScreen}
            options={{sidebarIconName: 'document-send-symbolic'}}
          />
          <Sidebar.Screen
            name="Archive"
            component={MailScreen}
            options={{
              sidebarIconName: 'folder-symbolic',
              sidebarStartsSection: true,
              sidebarSectionTitle: 'Folders',
            }}
            listeners={{
              sidebarItemPress: event => {
                if (locked) {
                  event.preventDefault();
                  setPrevented(true);
                }
              },
            }}
          />
          <Sidebar.Screen
            name="Spam"
            component={MailScreen}
            options={{sidebarIconName: 'user-trash-symbolic'}}
          />
        </Sidebar.Navigator>
      </NavigationContainer>
      {prevented && (
        <Text style={[styles.text, styles.prevented]}>
          Prevented picking the archive
        </Text>
      )}
    </Locked.Provider>
  );
}

function InboxScreen(_: AdwaitaSidebarScreenProps<ParamList, 'Inbox'>) {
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
  prevented: {position: 'absolute', right: 24, bottom: 24},
});
