import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';

import {Player, type VideoPlayer, type VideoPlayerState, type VideoSource} from './VideoPlayer';

/**
 * A player for `source`, which plays while the component is mounted, and
 * frees what it holds as it unmounts. `setup` sets it up as it is created,
 * such as to play it, and it plays a new `source` as it changes. While an
 * [`<Activity>`](https://react.dev/reference/react/Activity) hides the
 * component, the player frees what it holds, and loads again where it was as
 * it shows. Once the component has unmounted, the player plays nothing, even
 * in another component's view: a player that outlives it comes from
 * {@link createVideoPlayer}.
 *
 * @example
 * ```tsx
 * function Clip({uri}: {uri: string}) {
 *   const player = useVideoPlayer(uri, player => player.play());
 *   const playing = useVideoPlayerState(player, state => state.playing);
 *   return (
 *     <>
 *       <VideoView player={player} style={{width: 320}} />
 *       <Button
 *         title={playing ? 'Pause' : 'Play'}
 *         onPress={() => (playing ? player.pause() : player.play())}
 *       />
 *     </>
 *   );
 * }
 * ```
 */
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

/**
 * The player's state, or what `select` reads of it: the component renders
 * again when that changes, compared with `Object.is`. So `select` returns a
 * part of the state, such as `state => state.playing`, rather than a new
 * object, and a component that shows whether a player plays doesn't render
 * each time its time changes.
 *
 * @example
 * ```tsx
 * const currentTime = useVideoPlayerState(player, state => state.currentTime);
 * ```
 */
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
