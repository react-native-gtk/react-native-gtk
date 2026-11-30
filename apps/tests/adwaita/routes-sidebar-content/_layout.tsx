import {Text} from '@react-native-gtk/adwaita';
import {ListBox, ListBoxRow} from '@react-native-gtk/gtk/components';
import {router, Sidebar, usePathname} from '@react-native-gtk/router';
import {use} from 'react';
import {StyleSheet} from 'react-native';

import {CollapsedWidthContext} from '../components/CollapsedWidthContext';

const CHATS = ['Alice', 'Bob', 'Carol'];

// A sidebar of the app's own: a list of chats, each a page of chats/[id],
// which the router navigates to, then the saved messages, a page without
// params, which the navigator's navigation does. Picking one shows it, as
// the sidebar is collapsed, as each pick does. Collapsed, its rows are not
// selectable, as libadwaita's sidebars aren't.
export default function ChatsLayout() {
  const pathname = usePathname();
  return (
    <Sidebar
      sidebarTitle="Chats"
      collapsedWidth={use(CollapsedWidthContext)}
      sidebarContent={({navigation, collapsed}) => (
        <ListBox appearance="navigation-sidebar" selectionMode={collapsed ? 'none' : 'single'}>
          {CHATS.map(name => (
            <ListBoxRow
              key={name}
              selected={pathname === `/chats/${name}`}
              onSelect={() => router.navigate(`/chats/${name}`)}
              onActivate={() => router.navigate(`/chats/${name}`)}>
              <Text style={styles.row}>{name}</Text>
            </ListBoxRow>
          ))}
          <ListBoxRow
            selected={pathname === '/saved'}
            onSelect={() => navigation.navigate('saved')}
            onActivate={() => navigation.navigate('saved')}>
            <Text style={styles.row}>Saved</Text>
          </ListBoxRow>
        </ListBox>
      )}>
      <Sidebar.Screen name="index" options={{title: 'No Chat'}} />
      <Sidebar.Screen name="saved" options={{title: 'Saved'}} />
    </Sidebar>
  );
}

const styles = StyleSheet.create({
  row: {paddingVertical: 6},
});
