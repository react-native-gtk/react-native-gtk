import {useCallback, useSyncExternalStore} from 'react';
import type {ViewProps} from 'react-native';

import type {Player, VideoPlayer} from './VideoPlayer';
import VideoViewNativeComponent from './VideoViewNativeComponent';

/** {@link VideoView}'s props. */
export type VideoViewProps = ViewProps & {
  /**
   * The player whose frames it shows, or `null` for none. It shows its
   * background until the player has loaded, and once it has failed or is
   * released.
   */
  player: VideoPlayer | null;
  /**
   * How the video fills the view: whole, at its aspect ratio (`'contain'`),
   * filling it at its aspect ratio, cropped (`'cover'`), or stretched to it
   * (`'fill'`).
   *
   * @default 'contain'
   */
  contentFit?: 'contain' | 'cover' | 'fill';
};

/**
 * Shows a {@link VideoPlayer}'s frames, in a `GtkPicture`. Without a size in
 * its style, it is as large as the video once the player shows a frame, and
 * as tall as the video's aspect ratio makes the width it has. Assistive
 * technologies read it as an image, which its `accessibilityLabel`
 * describes.
 *
 * @example
 * ```tsx
 * <VideoView player={player} contentFit="cover" style={{width: 320, height: 180}} />
 * ```
 */
export default function VideoView({player, ...props}: VideoViewProps) {
  // Its native player, which it gets as its component mounts.
  const shown = player as Player | null;
  const subscribe = useCallback(
    (onChange: () => void) => {
      shown?.idListeners.add(onChange);
      return () => shown?.idListeners.delete(onChange);
    },
    [shown],
  );
  const id = useSyncExternalStore(subscribe, () => shown?.id ?? 0);
  return <VideoViewNativeComponent {...props} player={id} />;
}
