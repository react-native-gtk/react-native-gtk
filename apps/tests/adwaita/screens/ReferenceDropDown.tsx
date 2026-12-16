import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {DropDown} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {StyleSheet, View} from 'react-native';

import {albums} from '../reference';

const SORTS = [
  {value: 'title', label: 'Title'},
  {value: 'artist', label: 'Artist'},
];

// The music app the API reference shows on DropDown's page: a header bar
// titled Albums, with a drop-down at its start, centered at (43, 23), that
// sorts the albums by Title or Artist, and below, from (40, 70), the albums,
// sorted, three to a row, each a cover 200 by 200 with its title and artist.
// Run with the Adwaita package.
export default function ReferenceDropDownScreen() {
  const [sort, setSort] = useState('title');
  const sorted = [...albums].sort((a, b) =>
    sort === 'title' ? a.title.localeCompare(b.title) : a.artist.localeCompare(b.artist),
  );
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Albums"
          start={
            <DropDown
              accessibilityLabel="Sort By"
              items={SORTS}
              value={sort}
              onValueChange={setSort}
            />
          }
        />
      }>
      <View style={styles.page}>
        {sorted.map(album => (
          <View key={album.title} style={styles.album}>
            <View style={[styles.cover, {backgroundColor: album.color}]} />
            <Text variant="heading">{album.title}</Text>
            <Text dimmed>{album.artist}</Text>
          </View>
        ))}
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 40,
    padding: 40,
    paddingTop: 24,
  },
  album: {width: 200, gap: 2},
  cover: {width: 200, height: 200, borderRadius: 12, marginBottom: 8},
});
