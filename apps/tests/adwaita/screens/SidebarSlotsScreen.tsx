import {Text, ViewStack, ViewStackPage, ViewSwitcherSidebar} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/button';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// A view switcher sidebar, 260 wide on the left, beside the view stack it
// switches: above its rows, the account it shows, and below them, a button
// that adds a folder, a page of its own; GTK places both. Coordinates are in
// run.mts' scenarios.
export default function SidebarSlotsScreen() {
  const [page, setPage] = useState('inbox');
  const [folders, setFolders] = useState(0);
  return (
    <View style={styles.screen}>
      <View style={styles.sidebar}>
        <ViewSwitcherSidebar
          stack="slots"
          prefix={
            <View style={styles.account}>
              <Text variant="heading">Ada Lovelace</Text>
              <Text variant="caption" dimmed>
                ada@example.com
              </Text>
            </View>
          }
          suffix={
            <View style={styles.footer}>
              <Button
                title="New Folder"
                appearance="flat"
                onPress={() => setFolders(folders + 1)}
              />
            </View>
          }
        />
      </View>
      <ViewStack nativeID="slots" visiblePage={page} onVisiblePageChange={setPage}>
        <ViewStackPage name="inbox" title="Inbox" iconName="mail-unread-symbolic">
          <Text style={styles.content}>Inbox</Text>
        </ViewStackPage>
        <ViewStackPage name="sent" title="Sent" iconName="document-send-symbolic">
          <Text style={styles.content}>Sent</Text>
        </ViewStackPage>
        {Array.from({length: folders}, (_, index) => (
          <ViewStackPage
            key={index}
            name={`folder-${index + 1}`}
            title={`Folder ${index + 1}`}
            iconName="folder-symbolic">
            <Text style={styles.content}>Folder {index + 1}</Text>
          </ViewStackPage>
        ))}
      </ViewStack>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, flexDirection: 'row', backgroundColor: PlatformColor('window-bg-color')},
  sidebar: {width: 260, backgroundColor: PlatformColor('sidebar-bg-color')},
  account: {padding: 12, gap: 2},
  footer: {padding: 6},
  content: {padding: 24},
});
