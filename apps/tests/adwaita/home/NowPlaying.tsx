import {Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {
  MediaPlaybackPauseIcon,
  MediaSkipBackwardIcon,
  MediaSkipForwardIcon,
} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

import {Cover} from './Cover';
import {usePlayer} from './Player';

// How wide the bar is, at least, to keep to one line: the progress between
// the song and the buttons.
const WIDE = 560;

// The bar below every page of the music app, once something plays: what
// plays, with its cover, a third through, with the time played and its
// length, and the skip buttons around a suggested Pause button, in the
// accent color. Wide, it keeps to one line, the progress in the middle, as a
// desktop's player does; narrow, the progress goes below the song.
export function NowPlaying() {
  const {playing: album} = usePlayer();
  const [wide, setWide] = useState(false);
  if (album == null) {
    return null;
  }
  const progress = (
    <View style={wide ? styles.progressWide : styles.progress}>
      <Text variant="caption" numeric dimmed>
        1:16
      </Text>
      <View style={styles.track}>
        <View style={styles.played} />
      </View>
      <Text variant="caption" numeric dimmed>
        {album.length}
      </Text>
    </View>
  );
  return (
    <View
      style={[styles.bar, wide && styles.barWide]}
      onLayout={event => setWide(event.nativeEvent.layout.width >= WIDE)}>
      <Cover album={album} style={wide ? styles.coverWide : styles.cover} />
      <View style={wide ? styles.songWide : styles.song}>
        <Text variant="heading">{album.song}</Text>
        <Text variant="caption" dimmed>
          {album.artist} · {album.title}
        </Text>
        {!wide && progress}
      </View>
      {wide && progress}
      <View style={styles.controls}>
        <Button
          icon={MediaSkipBackwardIcon}
          tooltip="Previous"
          appearance="flat"
          shape="circular"
        />
        <Button
          icon={MediaPlaybackPauseIcon}
          tooltip="Pause"
          appearance="suggested"
          shape="circular"
        />
        <Button icon={MediaSkipForwardIcon} tooltip="Next" appearance="flat" shape="circular" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderColor: PlatformColor('headerbar-shade-color'),
  },
  barWide: {gap: 12, paddingVertical: 8},
  cover: {width: 52, borderRadius: 8},
  coverWide: {width: 40, borderRadius: 6},
  song: {flex: 1},
  songWide: {width: 170, flexShrink: 1},
  progress: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4},
  progressWide: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8},
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: PlatformColor('card-shade-color'),
  },
  played: {
    width: '34%',
    height: 4,
    borderRadius: 2,
    backgroundColor: PlatformColor('accent-bg-color'),
  },
  controls: {flexDirection: 'row', alignItems: 'center', gap: 6},
});
