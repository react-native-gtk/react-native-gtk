import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {ContextMenu} from '@react-native-gtk/gtk/components';
import {StyleSheet, View} from 'react-native';

const tracks = [
  {title: 'Morning Tide', length: '3:41'},
  {title: 'Small Hours', length: '4:07'},
  {title: 'Field Notes', length: '11:52'},
  {title: 'Letters Home', length: '2:58'},
];

// The playlist the API reference shows on ContextMenu's page: a header bar
// titled Road Trip, then, in a column 480 wide from x 160, from y 70, the
// tracks, each a row 48 high with a context menu, which the scenarios open
// on the second, at (300, 142): Play Next and Add to Queue, then Remove From
// Playlist. Run with the Adwaita package.
export default function ReferenceContextMenuScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Road Trip" />}>
      <View style={styles.page}>
        {tracks.map(track => (
          <ContextMenu
            key={track.title}
            style={styles.track}
            menu={[
              [{label: 'Play Next'}, {label: 'Add to Queue'}],
              [{label: 'Remove From Playlist'}],
            ]}>
            <Text style={styles.title}>{track.title}</Text>
            <Text numeric dimmed>
              {track.length}
            </Text>
          </ContextMenu>
        ))}
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {alignSelf: 'center', width: 480, paddingTop: 24},
  track: {flexDirection: 'row', alignItems: 'center', height: 48, paddingHorizontal: 12},
  title: {flex: 1},
});
