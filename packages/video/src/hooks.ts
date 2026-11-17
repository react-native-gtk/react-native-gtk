import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';

import {Player, type VideoPlayer, type VideoPlayerState, type VideoSource} from './VideoPlayer';

// A player for `source`, which plays while the component is mounted: `setup`
// sets it up as it is created, such as to play it, and it plays a new
// `source` as it changes.
export function useVideoPlayer(
  source: VideoSource,
  setup?: (player: VideoPlayer) => void,
): VideoPlayer {
  const [player] = useState(() => {
    const created = new Player(source);
    setup?.(created);
    return created;
  });

  useEffect(() => {
    player.replace(source);
  });

  useEffect(() => {
    player.attach();
    return () => player.detach();
  }, [player]);

  return player;
}

// The player's state, or what `select` reads of it: the component renders
// again when that changes, compared with Object.is, so `select` returns a
// part of the state, such as `state => state.playing`, rather than a new
// object.
export function useVideoPlayerState(player: VideoPlayer): VideoPlayerState;
export function useVideoPlayerState<T>(
  player: VideoPlayer,
  select: (state: VideoPlayerState) => T,
): T;
export function useVideoPlayerState<T>(
  player: VideoPlayer,
  select?: (state: VideoPlayerState) => T,
): T | VideoPlayerState {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const subscription = player.addListener('change', onChange);
      return () => subscription.remove();
    },
    [player],
  );
  const read = () => (select != null ? select(player.state) : player.state);
  return useSyncExternalStore(subscribe, read);
}
