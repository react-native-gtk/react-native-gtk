import {Avatar, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/button';
import {ListBox, ListBoxFlatList, ListBoxRow} from '@react-native-gtk/gtk/list-box';
import {useRef, useState} from 'react';
import {type FlatList, PlatformColor, StyleSheet, View} from 'react-native';

import {useLogWhenDone} from '../../support/useLogWhenDone';

const NAMES = ['Alice', 'Bob', 'Carol', 'Dave', 'Erin', 'Frank', 'Grace', 'Heidi'];
const CHATS = Array.from({length: 60}, (_, index) => ({
  id: String(index),
  name: `${NAMES[index % NAMES.length]} ${index}`,
  // Some previews wrap, so rows differ in height.
  preview: index % 5 === 0 ? 'A longer message that wraps onto a second line here' : 'See you',
}));

type Chat = (typeof CHATS)[number];

// A chat's row, which logs once the list's last has mounted, as FlatList
// renders its rows a batch at a time.
function ChatRow({chat, last}: {chat: Chat; last: boolean}) {
  useLogWhenDone('List box: rendered', last);
  return (
    <View style={styles.row}>
      <Avatar size={32} text={chat.name} showInitials />
      <View style={styles.texts}>
        <Text variant="heading">{chat.name}</Text>
        <Text dimmed>{chat.preview}</Text>
      </View>
    </View>
  );
}

// A ListBoxFlatList of 60 chats in a navigation sidebar's style, 300 wide
// at the window's left, full height, with a header and a footer. Beside it,
// from (324, 24): a button that scrolls to the 30th chat, which puts it at
// the top, and below it one that makes the list follow selections or not;
// then what is selected and what was activated, and a ListBox in the rich
// list style with three rows, whose second a person cannot activate.
// Run with the Adwaita package.
export default function ListBoxScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [activated, setActivated] = useState<string[]>([]);
  const list = useRef<FlatList<Chat>>(null);
  return (
    <View style={styles.screen}>
      <View style={styles.sidebar}>
        <ListBoxFlatList
          ref={list}
          appearance="navigation-sidebar"
          data={CHATS}
          keyExtractor={chat => chat.id}
          selectedKey={selected}
          onSelect={item => {
            if (follow) {
              setSelected(item?.key ?? null);
            }
          }}
          onActivate={({key}) => setActivated(previous => [...previous, key])}
          ListHeaderComponent={<Text variant="heading">Chats</Text>}
          ListFooterComponent={<Text dimmed>60 chats</Text>}
          renderItem={({item, index}) => <ChatRow chat={item} last={index === CHATS.length - 1} />}
        />
      </View>
      <View style={styles.pane}>
        <Button title="Scroll to 30" onPress={() => list.current?.scrollToIndex({index: 30})} />
        <Button
          title={follow ? 'Ignore selections' : 'Follow selections'}
          onPress={() => setFollow(current => !current)}
        />
        <Text>Selected: {selected ?? 'none'}</Text>
        <Text>Activated: {activated.join(', ')}</Text>
        <ListBox appearance="rich-list" selectionMode="none" style={styles.rich}>
          <ListBoxRow onActivate={() => setActivated(previous => [...previous, 'first'])}>
            <Text>First</Text>
          </ListBoxRow>
          <ListBoxRow activatable={false}>
            <Text>Not activatable</Text>
          </ListBoxRow>
          <ListBoxRow onActivate={() => setActivated(previous => [...previous, 'third'])}>
            <Text>Third</Text>
          </ListBoxRow>
        </ListBox>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, flexDirection: 'row', backgroundColor: PlatformColor('window-bg-color')},
  sidebar: {width: 300},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  texts: {flex: 1},
  pane: {flex: 1, padding: 24, gap: 12, alignItems: 'flex-start'},
  rich: {alignSelf: 'stretch'},
});
