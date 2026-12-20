import {
  type AdwaitaSidebarScreenProps,
  createAdwaitaSidebarNavigator,
} from '@react-native-gtk/navigation';
import {NavigationContainer} from '@react-navigation/native';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A sidebar navigator's screen, from x 200, with a 46-pixel bar below its
// 46-pixel header bar, both raised over its blue content, as one group of the
// navigator's toolbar view, and a 46-pixel bottom bar, at y 554. Its content
// has two 96 by 34 buttons, which set the screen's options: one that hides the
// bars, at (224, 116), and one that extends the content to both edges, at
// (332, 116).
type ParamList = {Inbox: undefined};

const Sidebar = createAdwaitaSidebarNavigator<ParamList>();

export default function SidebarTopBarScreen() {
  return (
    <NavigationContainer>
      <Sidebar.Navigator sidebarTitle="Mail">
        <Sidebar.Screen
          name="Inbox"
          component={Content}
          options={{
            topBar: () => <Bar text="A top bar" />,
            topBarStyle: 'raised',
            bottomBar: () => <Bar text="A bottom bar" />,
          }}
        />
      </Sidebar.Navigator>
    </NavigationContainer>
  );
}

function Content({navigation}: AdwaitaSidebarScreenProps<ParamList, 'Inbox'>) {
  return (
    <View style={styles.content}>
      <Pressable
        onPress={() => navigation.setOptions({revealTopBars: false, revealBottomBars: false})}
        style={styles.button}>
        <Text style={styles.text}>Hide bars</Text>
      </Pressable>
      <Pressable
        onPress={() =>
          navigation.setOptions({extendContentToTopEdge: true, extendContentToBottomEdge: true})
        }
        style={styles.button}>
        <Text style={styles.text}>Extend</Text>
      </Pressable>
    </View>
  );
}

function Bar({text}: {text: string}) {
  return (
    <View style={styles.bar}>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 24,
    gap: 12,
    backgroundColor: '#99c1f1',
  },
  button: {
    width: 96,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  bar: {height: 46, justifyContent: 'center', paddingHorizontal: 24},
  text: {fontSize: 15, color: '#3d3846'},
});
