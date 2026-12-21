import {
  HeaderBar,
  ListBox,
  ListBoxRow,
  SearchBar,
  Text,
  ToggleButton,
  ToolbarView,
} from '@react-native-gtk/widgets';
import {LoupeIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

import {albums} from '../support/reference';

// The albums the API reference shows on SearchBar's page: a header bar
// titled Albums, with its search toggle on, and under it the search bar,
// searching for Mira, then, 24 from the window's sides, a ListBox in the
// rich list style of the albums by Mira Sol, each a row with its cover, title
// and artist.
export default function ReferenceSearchBarScreen() {
  const [searching, setSearching] = useState(true);
  const [query, setQuery] = useState('Mira');
  const found = albums.filter(album =>
    `${album.title} ${album.artist}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <ToolbarView
      topBar={
        <>
          <HeaderBar
            title="Albums"
            end={
              <ToggleButton
                icon={LoupeIcon}
                tooltip="Search"
                active={searching}
                onActiveChange={setSearching}
              />
            }
          />
          <SearchBar
            searchMode={searching}
            onSearchModeChange={setSearching}
            value={query}
            onChangeText={setQuery}
            placeholder="Search Albums"
          />
        </>
      }>
      <View style={styles.content}>
        <ListBox appearance="rich-list" selectionMode="none">
          {found.map(album => (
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
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, backgroundColor: PlatformColor('window-bg-color')},
  album: {flexDirection: 'row', alignItems: 'center', gap: 12},
  cover: {width: 40, height: 40, borderRadius: 6},
});
