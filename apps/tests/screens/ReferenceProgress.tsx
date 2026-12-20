import {
  HeaderBar,
  ListBox,
  ListBoxRow,
  ProgressBar,
  Text,
  ToolbarView,
} from '@react-native-gtk/widgets';
import {StyleSheet, View} from 'react-native';

import {albums} from '../support/reference';

// How many of each album's songs have downloaded, of how many.
const SONGS = [
  {done: 12, total: 12},
  {done: 7, total: 10},
  {done: 2, total: 9},
  {done: 0, total: 11},
];

// The downloads the API reference shows on ProgressBar's page: a header bar
// titled Downloads, and albums downloading, a list in the rich list style,
// each a row with its cover, title and artist, and a progress bar of its
// songs, 24 from the window's sides.
export default function ReferenceProgressScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Downloads" />}>
      <View style={styles.content}>
        <ListBox appearance="rich-list" selectionMode="none">
          {SONGS.map(({done, total}, index) => {
            const album = albums[index];
            return (
              <ListBoxRow key={album.title} style={styles.album}>
                <View style={[styles.cover, {backgroundColor: album.color}]} />
                <View style={styles.details}>
                  <Text variant="heading">{album.title}</Text>
                  <Text variant="caption" dimmed>
                    {album.artist}
                  </Text>
                </View>
                <ProgressBar
                  progress={done / total}
                  text={`${done} of ${total} songs`}
                  accessibilityLabel={album.title}
                  style={styles.progress}
                />
              </ListBoxRow>
            );
          })}
        </ListBox>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24},
  album: {flexDirection: 'row', alignItems: 'center', gap: 12},
  cover: {width: 40, height: 40, borderRadius: 6},
  details: {flex: 1},
  progress: {width: 220},
});
