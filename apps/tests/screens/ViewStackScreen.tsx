import {
  HeaderBar,
  ToolbarView,
  ViewStack,
  ViewStackPage,
  ViewSwitcher,
  ViewSwitcherBar,
} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A view stack of three pages, Inbox, with a badge of 3, Sent and Archive,
// which a view switcher in the header bar switches, and a view switcher bar
// at the bottom, while it shows. Each page has, at (24, 70), a 160 by 40
// button that makes the view stack follow the switchers or not, and at
// (24, 134) one that shows the bar or hides it, and shows the page the user
// switched to last.
// Run with the Adwaita package.
export default function ViewStackScreen() {
  const [page, setPage] = useState('inbox');
  const [follow, setFollow] = useState(true);
  const [bar, setBar] = useState(false);
  const [switched, setSwitched] = useState('none');
  const content = (title: string) => (
    <View style={styles.content}>
      <Button
        label={follow ? 'Ignore switches' : 'Follow switches'}
        onPress={() => setFollow(current => !current)}
      />
      <Button
        label={bar ? 'Hide bar' : 'Show bar'}
        onPress={() => setBar(current => !current)}
      />
      <Text style={styles.text}>{title}</Text>
      <Text style={styles.text}>Switched to: {switched}</Text>
    </View>
  );
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          titleWidget={<ViewSwitcher stack="mail" policy="wide" />}
        />
      }
      bottomBar={<ViewSwitcherBar stack="mail" reveal={bar} />}>
      <ViewStack
        nativeID="mail"
        visiblePage={page}
        onVisiblePageChange={name => {
          setSwitched(name);
          if (follow) {
            setPage(name);
          }
        }}>
        <ViewStackPage
          name="inbox"
          title="Inbox"
          iconName="mail-unread-symbolic"
          badgeNumber={3}>
          {content('The inbox')}
        </ViewStackPage>
        <ViewStackPage
          name="sent"
          title="Sent"
          iconName="document-send-symbolic">
          {content('Sent mail')}
        </ViewStackPage>
        <ViewStackPage
          name="archive"
          title="Archive"
          iconName="folder-symbolic">
          {content('The archive')}
        </ViewStackPage>
      </ViewStack>
    </ToolbarView>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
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
});
