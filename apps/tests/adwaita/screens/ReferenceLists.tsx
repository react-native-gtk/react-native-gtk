import {Text} from '@react-native-gtk/adwaita';
import {ListBox, ListBoxFlatList, ListBoxRow} from '@react-native-gtk/gtk/components';
import {ClockIcon, HeartIcon, MusicPlaylistIcon, SunIcon} from '@react-native-gtk/icons';
import {PlatformColor, StyleSheet, View} from 'react-native';

import {albums} from '../reference';

const playlists = [
  {id: 'favorites', title: 'Favorites', Icon: HeartIcon},
  {id: 'recent', title: 'Recently Played', Icon: ClockIcon},
  {id: 'road-trip', title: 'Road Trip', Icon: MusicPlaylistIcon},
  {id: 'summer', title: 'Summer', Icon: SunIcon},
];

// The lists the API reference shows on ListBox's, ListBoxRow's and
// ListBoxFlatList's pages: at the left, a sidebar 240 wide of playlists, a
// ListBoxFlatList in the navigation sidebar's style, with Road Trip
// selected, and at the right, from (288, 24), 488 wide, a ListBox in the
// rich list style of albums, each a row with its cover, title and artist.
// Run with the Adwaita package.
export default function ReferenceListsScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.sidebar}>
        <ListBoxFlatList
          appearance="navigation-sidebar"
          data={playlists}
          keyExtractor={playlist => playlist.id}
          selectedKey="road-trip"
          renderItem={({item}) => (
            <View style={styles.playlist}>
              <item.Icon />
              <Text>{item.title}</Text>
            </View>
          )}
        />
      </View>
      <View style={styles.content}>
        <ListBox appearance="rich-list" selectionMode="none">
          {albums.slice(0, 4).map(album => (
            <ListBoxRow key={album.title} style={styles.album}>
              <View style={[styles.cover, {backgroundColor: album.color}]} />
              <View>
                <Text variant="heading">{album.title}</Text>
                <Text variant="caption" dimmed>
                  {album.artist}
                </Text>
              </View>
            </ListBoxRow>
          ))}
        </ListBox>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, flexDirection: 'row', backgroundColor: PlatformColor('window-bg-color')},
  sidebar: {width: 240, backgroundColor: PlatformColor('sidebar-bg-color')},
  playlist: {flexDirection: 'row', alignItems: 'center', gap: 12},
  content: {flex: 1, padding: 24},
  album: {flexDirection: 'row', alignItems: 'center', gap: 12},
  cover: {width: 40, height: 40, borderRadius: 6},
});
