import {ActionRow, BoxedList, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {MediaPlaybackStartIcon, MediaPlaylistShuffleIcon} from '@react-native-gtk/icons';
import {ScrollView, StyleSheet, View} from 'react-native';

import {type Album, albums} from '../albums';
import {Cover} from '../home/Cover';
import {usePlayer} from '../home/Player';

// The mix's own cover: a sunrise.
const cover: Album = {...albums[5], colors: ['#ffd98a', '#f0735a']};

// The mix's length, from its songs': 33 min.
const seconds = albums.reduce((total, album) => {
  const [minutes, rest] = album.length.split(':').map(Number);
  return total + minutes * 60 + rest;
}, 0);

// A mix: its cover beside its title and its Play and Shuffle buttons, then its
// songs in a boxed list, each with its album's cover and its length.
export default function MorningRun() {
  const {play} = usePlayer();

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Cover album={cover} style={styles.cover} />
        <View style={styles.about}>
          <Text variant="title-1">Morning Run</Text>
          <Text dimmed>
            {albums.length} songs · {Math.round(seconds / 60)} min
          </Text>
          <View style={styles.buttons}>
            <Button
              title="Play"
              icon={MediaPlaybackStartIcon}
              appearance="suggested"
              shape="pill"
              onPress={() => play(albums[0])}
            />
            <Button title="Shuffle" icon={MediaPlaylistShuffleIcon} shape="pill" />
          </View>
        </View>
      </View>
      <BoxedList>
        {albums.map(album => (
          <ActionRow
            key={album.song}
            title={album.song}
            subtitle={album.artist}
            prefix={<Cover album={album} style={styles.rowCover} />}
            suffix={
              <Text numeric dimmed>
                {album.length}
              </Text>
            }
            onActivate={() => play(album)}
          />
        ))}
      </BoxedList>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {padding: 24, gap: 24},
  header: {flexDirection: 'row', alignItems: 'center', gap: 24},
  cover: {width: 128, borderRadius: 12},
  about: {flex: 1, gap: 4},
  buttons: {flexDirection: 'row', gap: 10, marginTop: 10},
  rowCover: {width: 40, borderRadius: 6},
});
