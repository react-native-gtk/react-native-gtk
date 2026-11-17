import {
  useVideoPlayer,
  useVideoPlayerState,
  VideoView,
  type VideoPlayer,
} from '@react-native-gtk/video';
import {useEffect, useState, type ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// A 2 second VP8 clip, 160 by 90 at 10 frames a second, of GStreamer's test
// ball, which moves each frame.
const clip = require('../assets/ball.webm');

// Cells at y 24 show one player, paused at its first frame: at its natural
// size at x 24, 160 by 90; given a width of 200 alone at x 208, as tall as
// its aspect ratio makes it, 112.5; and 120 by 120 at x 432 covering and at x
// 576 filling. At y 200: at x 24 a player paused for the buttons, at x 208 a
// file that doesn't exist, which shows its gray background, at x 392 a clip
// played to its end, which shows its last frame, and at x 576 a clip that
// loops, which moves. Labels are below each. The buttons, 100 by 32 at x 24:
// Seek at y 330 moves the paused player to 1.5 seconds; Move at y 372 shows
// it at x 576, y 330 instead, where it was; Release at y 414 releases it, and
// its view shows its background. The events are listed at x 160, y 330, a
// line for each player, in the same order whenever they come. Logs "Videos:
// done" once the players have loaded, the missing file has failed, the
// played clip has ended and the looping clip has started again, and "Videos:
// seeked" once the seek has finished.
export default function Videos() {
  const shared = useVideoPlayer(clip);
  const paused = useVideoPlayer(clip);
  const missing = useVideoPlayer('/nonexistent/video.webm', player => player.play());
  const ending = useVideoPlayer(clip, player => {
    player.muted = true;
    player.play();
  });
  const looping = useVideoPlayer(clip, player => {
    player.muted = true;
    player.loop = true;
    player.timeUpdateInterval = 100;
    player.play();
  });

  const sharedState = useVideoPlayerState(shared);
  const pausedReady = useVideoPlayerState(paused, state => state.status === 'ready');
  const pausedTime = useVideoPlayerState(paused, state => state.currentTime);
  const missingError = useVideoPlayerState(missing, state => state.status === 'error');
  const ended = useVideoPlayerState(ending, state => state.ended);
  const looped = useLooped(looping);
  const [moved, setMoved] = useState(false);

  const loaded =
    sharedState.status === 'ready' && sharedState.duration > 0 && sharedState.naturalSize.width > 0;
  const seeked = pausedTime > 1.4;
  useLogWhenDone('Videos: done', loaded && pausedReady && missingError && ended && looped !== '');
  useLogWhenDone('Videos: seeked', seeked);

  const events = [
    loaded &&
      `shared: ${sharedState.duration.toFixed(1)}s, ` +
        `${sharedState.naturalSize.width}x${sharedState.naturalSize.height}`,
    seeked && `paused: at ${pausedTime.toFixed(1)}s`,
    missingError && 'missing: error',
    ended && 'ending: ended',
    looped !== '' && `looping: ${looped}`,
  ].filter(event => event !== false);

  return (
    <View style={styles.screen}>
      <Cell left={24} top={24} label="natural">
        <VideoView player={shared} accessibilityLabel="A ball" />
      </Cell>
      <Cell left={208} top={24} label="width">
        <VideoView player={shared} style={styles.wide} />
      </Cell>
      <Cell left={432} top={24} label="cover">
        <VideoView player={shared} contentFit="cover" style={styles.square} />
      </Cell>
      <Cell left={576} top={24} label="fill">
        <VideoView player={shared} contentFit="fill" style={styles.square} />
      </Cell>
      <Cell left={24} top={200} label="paused">
        <VideoView player={moved ? null : paused} style={styles.clip} />
      </Cell>
      <Cell left={208} top={200} label="missing">
        <VideoView player={missing} style={styles.clip} />
      </Cell>
      <Cell left={392} top={200} label="ended">
        <VideoView player={ending} style={styles.clip} />
      </Cell>
      <Cell left={576} top={200} label="looping">
        <VideoView player={looping} style={styles.clip} />
      </Cell>
      <Cell left={576} top={330} label="moved">
        <VideoView player={moved ? paused : null} style={styles.clip} />
      </Cell>
      <Button top={330} label="Seek" onPress={() => paused.seek(1.5)} />
      <Button top={372} label="Move" onPress={() => setMoved(true)} />
      <Button top={414} label="Release" onPress={() => paused.release()} />
      <Text style={styles.events}>{events.join('\n')}</Text>
    </View>
  );
}

// What `player` says once it has started again, or ''.
function useLooped(player: VideoPlayer): string {
  const [looped, setLooped] = useState('');
  useEffect(() => {
    const subscription = player.addListener('change', (state, previous) => {
      if (state.currentTime < previous.currentTime) {
        setLooped(`looped, of ${state.duration.toFixed(1)}s`);
      }
    });
    return () => subscription.remove();
  }, [player]);
  return looped;
}

function Cell({
  left,
  top,
  label,
  children,
}: {
  left: number;
  top: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.cell, {left, top}]}>
      {children}
      <Text>{label}</Text>
    </View>
  );
}

function Button({top, label, onPress}: {top: number; label: string; onPress: () => void}) {
  return (
    <Pressable style={[styles.button, {top}]} onPress={onPress}>
      <Text>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  cell: {position: 'absolute', alignItems: 'flex-start'},
  wide: {width: 200},
  square: {width: 120, height: 120, backgroundColor: '#ccc'},
  clip: {width: 160, height: 90, backgroundColor: '#ccc'},
  button: {
    position: 'absolute',
    left: 24,
    width: 100,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ddd',
  },
  events: {position: 'absolute', left: 160, top: 330},
});
