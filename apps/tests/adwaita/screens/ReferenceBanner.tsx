import {Banner, HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {ListBox, ListBoxRow} from '@react-native-gtk/gtk/components';
import {StyleSheet, View} from 'react-native';

import {albums} from '../reference';

// The albums the API reference shows on Banner's page, offline: a header bar
// titled Albums, the Offline banner below it, with Reconnect, and the
// albums downloaded, a list in the rich list style, each a row with its
// cover, title and artist, 24 from the window's sides. Run with the Adwaita
// package.
export default function ReferenceBannerScreen() {
  return (
    <ToolbarView
      topBar={
        <>
          <HeaderBar title="Albums" />
          <Banner title="Offline, showing downloaded albums" buttonLabel="Reconnect" />
        </>
      }>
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
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24},
  album: {flexDirection: 'row', alignItems: 'center', gap: 12},
  cover: {width: 40, height: 40, borderRadius: 6},
});
