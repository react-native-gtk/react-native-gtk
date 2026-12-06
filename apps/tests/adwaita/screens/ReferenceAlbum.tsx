import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {MusicNoteIcon} from '@react-native-gtk/icons';
import {ScrollView, StyleSheet, View} from 'react-native';

import {albums} from '../reference';

const album = albums[2];
const tracks = [
  {title: 'Morning Tide', length: '3:41'},
  {title: 'Small Hours', length: '4:07'},
  {title: 'Field Notes', length: '11:52'},
  {title: 'Letters Home', length: '2:58'},
];

// The album the API reference shows on Text's page: a header bar titled
// Album, then, in a column 480 wide from x 160, from y 70, the album's
// cover, 120 across, beside its title (title-1), its artist (title-4), and a
// dimmed caption, then its tracks, each a number, a title, and its length in
// numeric digits. Run with the Adwaita package.
export default function ReferenceAlbumScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Album" />}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <View style={styles.header}>
            <View style={[styles.cover, {backgroundColor: album.color}]}>
              <MusicNoteIcon size={48} color="white" />
            </View>
            <View style={styles.titles}>
              <Text variant="title-1">{album.title}</Text>
              <Text variant="title-4">{album.artist}</Text>
              <Text variant="caption" dimmed>
                2024 · {tracks.length} songs · 22 min
              </Text>
            </View>
          </View>
          <View>
            {tracks.map((track, index) => (
              <View key={track.title} style={styles.track}>
                <Text numeric dimmed style={styles.number}>
                  {index + 1}
                </Text>
                <Text style={styles.trackTitle}>{track.title}</Text>
                <Text numeric dimmed>
                  {track.length}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {width: 480, gap: 24},
  header: {flexDirection: 'row', alignItems: 'center', gap: 24},
  cover: {
    width: 120,
    height: 120,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {gap: 4},
  track: {flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10},
  number: {width: 16, textAlign: 'right'},
  trackTitle: {flex: 1},
});
