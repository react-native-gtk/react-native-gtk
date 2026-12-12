import {HeaderBar, Text, ToggleGroup, ToolbarView} from '@react-native-gtk/adwaita';
import {Button, MenuButton, Popover, usePopover} from '@react-native-gtk/gtk/components';
import {SpeedometerIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';

import {albums} from '../reference';

// The music app the API reference shows on Popover's and MenuButton's pages:
// a header bar titled Music, with a playback speed button at its end, at
// (737, 23), whose popover holds a heading and the speeds; and below, from
// (40, 70), three album covers, 200 by 200, 40 apart, the first of which,
// centered at (140, 170), opens a popover of the album: its title, its
// artist, and Play and Add to Queue. Run with the Adwaita package.
export default function ReferencePopoverScreen() {
  const [speed, setSpeed] = useState('1');
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Music"
          end={
            <MenuButton
              icon={SpeedometerIcon}
              accessibilityLabel="Playback Speed"
              popover={<Speeds speed={speed} onSpeedChange={setSpeed} />}
            />
          }
        />
      }>
      <View style={styles.page}>
        {albums.slice(0, 3).map(album => (
          <Popover
            key={album.title}
            visible={opened === album.title}
            onRequestClose={() => setOpened(null)}
            content={<AlbumDetails title={album.title} artist={album.artist} />}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={album.title}
              style={[styles.cover, {backgroundColor: album.color}]}
              onPress={() => setOpened(album.title)}
            />
          </Popover>
        ))}
      </View>
    </ToolbarView>
  );
}

function Speeds({speed, onSpeedChange}: {speed: string; onSpeedChange: (speed: string) => void}) {
  return (
    <View style={styles.speeds}>
      <Text variant="heading">Playback Speed</Text>
      <ToggleGroup
        toggles={['0.5', '1', '1.5', '2'].map(name => ({name, label: `${name}×`}))}
        active={speed}
        onActiveChange={onSpeedChange}
      />
    </View>
  );
}

function AlbumDetails({title, artist}: {title: string; artist: string}) {
  const popover = usePopover();
  return (
    <View style={styles.details}>
      <View>
        <Text variant="heading">{title}</Text>
        <Text dimmed>{artist}</Text>
      </View>
      <View style={styles.actions}>
        <Button title="Play" appearance="suggested" shape="pill" onPress={popover.close} />
        <Button title="Add to Queue" shape="pill" onPress={popover.close} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Each cover as large as its Popover, which points at it.
  page: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 40,
    padding: 40,
    paddingTop: 24,
  },
  cover: {width: 200, height: 200, borderRadius: 12},
  speeds: {gap: 12, padding: 6},
  details: {gap: 16, padding: 6},
  actions: {flexDirection: 'row', gap: 12},
});
