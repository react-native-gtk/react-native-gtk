import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {
  HeartIcon,
  MediaPlaybackStartIcon,
  MediaPlaylistShuffleIcon,
  ShareIcon,
} from '@react-native-gtk/icons';
import {StyleSheet, View} from 'react-native';

import {albums} from '../reference';

const album = albums[1];

// The album the API reference shows on Button's page: a header bar, then,
// centered from y 70, the album's cover, 160 across, its title and artist,
// and below them, from y 315, a row of buttons: Play, a suggested pill with
// an icon, Shuffle, a pill, and a flat heart and a share icon, each circular,
// with a tooltip. Run with the Adwaita package.
export default function ReferenceButtonsScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Album" />}>
      <View style={styles.page}>
        <View style={[styles.cover, {backgroundColor: album.color}]} />
        <View style={styles.titles}>
          <Text variant="title-2">{album.title}</Text>
          <Text dimmed>{album.artist}</Text>
        </View>
        <View style={styles.actions}>
          <Button title="Play" icon={MediaPlaybackStartIcon} appearance="suggested" shape="pill" />
          <Button title="Shuffle" icon={MediaPlaylistShuffleIcon} shape="pill" />
          <Button icon={HeartIcon} tooltip="Add to Favorites" appearance="flat" shape="circular" />
          <Button icon={ShareIcon} tooltip="Share" appearance="flat" shape="circular" />
        </View>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, alignItems: 'center', paddingTop: 24, gap: 16},
  cover: {width: 160, height: 160, borderRadius: 12},
  titles: {alignItems: 'center', gap: 2},
  actions: {flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8},
});
