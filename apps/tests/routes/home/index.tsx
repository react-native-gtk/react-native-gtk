import {Text} from '@react-native-gtk/widgets';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';

import {albums} from '../../support/albums';
import {Cover} from '../../support/home/Cover';
import {usePlayer} from '../../support/home/Player';

export default function Albums() {
  const {play} = usePlayer();

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text variant="title-4">Recently Added</Text>
      <View style={styles.grid}>
        {albums.map(album => (
          <Pressable
            key={album.title}
            accessibilityRole="button"
            accessibilityLabel={`Play ${album.title}`}
            onPress={() => play(album)}
            style={styles.album}>
            <Cover album={album} style={styles.cover} />
            <Text variant="heading">{album.title}</Text>
            <Text variant="caption" dimmed>
              {album.artist}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {padding: 24, paddingTop: 12, gap: 14},
  // As many columns of 120 or more as fit, which share the width.
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 20},
  album: {flexGrow: 1, flexBasis: 120, gap: 2},
  cover: {marginBottom: 6},
});
