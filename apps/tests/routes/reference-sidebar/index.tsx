import {Text} from '@react-native-gtk/widgets';
import {MusicNoteSingleIcon} from '@react-native-gtk/icons';
import {ScrollView, StyleSheet, View} from 'react-native';

import {albums} from '../../support/reference';

export default function Albums() {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {albums.map(album => (
        <View key={album.title} style={styles.album}>
          <View style={[styles.cover, {backgroundColor: album.color}]}>
            <MusicNoteSingleIcon size={40} color="white" />
          </View>
          <Text variant="heading" numberOfLines={1}>
            {album.title}
          </Text>
          <Text variant="caption" dimmed numberOfLines={1}>
            {album.artist}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {flexDirection: 'row', flexWrap: 'wrap', padding: 24, gap: 24},
  album: {width: 168, gap: 2},
  cover: {
    width: 168,
    height: 168,
    borderRadius: 12,
    marginBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
