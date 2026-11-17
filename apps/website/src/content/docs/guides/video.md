---
title: Video
description: Playing video with GStreamer.
---

`@react-native-gtk/video` plays video with [GStreamer](https://gstreamer.freedesktop.org/)'s
GstPlay, as GNOME's own video player does, and shows it in `GtkPicture`s. Each player runs on a
thread of its own, so the app's interface never waits for a video, and frames go to GTK through
GStreamer's GTK 4 sink, on the GPU where GTK draws with GL.

```sh
npm install @react-native-gtk/video
```

It's a native package, which `npm run gtk` links into the app. GNOME's runtime has GStreamer, its
GTK 4 sink and the decoders of open formats, such as WebM's VP8, VP9 and AV1, and Freedesktop's
codecs-extra extension, which Flatpak installs with the runtime, has those of H.264, H.265 and
AAC. So the app's Flatpak manifest needs nothing more; the package gives it the sound server
(`--socket=pulseaudio`). Outside Flatpak, the system needs GStreamer 1.28 or later with GstPlay
(`gstreamer1-plugins-bad-free-devel` on Fedora, to build the app), its GTK 4 plugin
(`gstreamer1-plugin-gtk4`) and the decoders the videos use.

A player plays a video, and a `VideoView` shows a player's frames. They are apart, so a player
can load before anything shows it, show in several views at once, and move from one view to
another, as a video in a chat opens in a media viewer, without loading again or losing its place.

```tsx
import {useVideoPlayer, useVideoPlayerState, VideoView} from '@react-native-gtk/video';

function Clip({uri}: {uri: string}) {
  const player = useVideoPlayer(uri, player => player.play());
  const playing = useVideoPlayerState(player, state => state.playing);
  const currentTime = useVideoPlayerState(player, state => state.currentTime);
  const duration = useVideoPlayerState(player, state => state.duration);

  return (
    <>
      <VideoView player={player} style={{width: 320}} />
      <Button
        title={playing ? 'Pause' : 'Play'}
        onPress={() => (playing ? player.pause() : player.play())}
      />
      <Text>{`${currentTime.toFixed(0)} of ${duration.toFixed(0)} seconds`}</Text>
    </>
  );
}
```

An animation that a chat sends as a video, as a GIF often is, plays muted and over again, without
a gap:

```tsx
const player = useVideoPlayer(uri, player => {
  player.muted = true;
  player.loop = true;
  player.play();
});
```

A player plays whether a view shows it or not, until it pauses: the app pauses what it doesn't
show, such as the videos of a page it left. While a video plays with its sound, the screen stays
on, and a muted one, such as an animation, lets it turn off. The subtitles a video holds show over
it. A player plays a sound alone too, such as a voice message, which has no natural size and lets
the screen turn off.

## Players

`useVideoPlayer(source, setup?)` creates a player that plays while the component is mounted, and
frees what it holds as it unmounts. `setup` sets it up as it is created, and a new `source` plays
as it changes. While an [`<Activity>`](https://react.dev/reference/react/Activity) hides the
component, the player frees what it holds, and it loads again as it shows: where it was, or at its
start if it had ended. Once the component has unmounted, the player shows and plays nothing, even
in another component's view. A player that outlives the component that created it comes from
`createVideoPlayer(source)` instead, and lives until its `release()`, which the app calls once
it's done with it: a video that opens in a media viewer from a message in a list, which can
unmount the message as it scrolls, or one that plays on in a small player as the user scrolls
away.

A source is what the player plays: a URL, a file's path or `file` URI, `{uri}` with one, such as a
[`File`](/guides/file-system/), a `require`d asset, or `null` for nothing.

| | |
| --- | --- |
| `play()` | Plays, once it has loaded or buffered enough: from its start if it has ended, and loading it again if it has failed. |
| `pause()` | Stays where it is. |
| `seek(seconds)` | Moves to the frame at `seconds`, within its duration, once it has loaded. Seeks asked while one runs, as a slider asks, make one, to the last. A stream that doesn't say its length seeks only to its start. |
| `replace(source)` | Plays another source, from its start. It stays playing or paused. |
| `release()` | Stops and frees it. Views that show it show nothing, its state is idle, and it does nothing more. |
| `loop` | Whether it starts again at its end, without a gap, rather than ending. `false` at first. |
| `muted` | Whether it plays without sound, which lets the screen turn off while it plays. `false` at first. |
| `volume` | From 0 to 1, linear. 1 at first. |
| `playbackRate` | How fast it plays, above 0, at the same pitch. 1 at first. |
| `timeUpdateInterval` | How often `currentTime` updates while it plays, in milliseconds: 250 at first, or 0 for only as it loads, seeks, pauses and ends. |

## State

`player.state` says what the player is doing, as a new object each time that changes.
`useVideoPlayerState(player, select)` renders the component again when what `select` reads of it
changes, so a component that shows whether a player plays doesn't render each time its time
does. `select` returns a part of the state, compared with `Object.is`, rather than a new object.

| | |
| --- | --- |
| `status` | `'idle'` with nothing to play, `'loading'` while it loads or buffers what it needs to play on, `'ready'` once it shows its frame, or `'error'`. |
| `error` | GStreamer's message while the status is `'error'`, such as for a file that doesn't exist or a format it has no decoder for. |
| `playing` | Whether it plays, or will once it has loaded or buffered: from `play()` until `pause()`, its end or an error. It changes as `play()` and `pause()` are called. |
| `ended` | Whether it has played to its end, and doesn't loop, until it plays or seeks again. |
| `currentTime` | Where it is, in seconds. |
| `duration` | Its length in seconds, as soon as the stream says, or 0. |
| `naturalSize` | `{width, height}` in pixels, as it shows, or 0 by 0 until it shows a frame, and for a sound alone. |

`player.addListener('change', (state, previous) => …)` calls a listener with each change, and
returns a subscription to `remove()`. It plays to its end as `ended` turns true:
`state.ended && !previous.ended`.

## VideoView

| | |
| --- | --- |
| `player` | The player whose frames it shows, or `null`. Until the player has loaded, and once it has failed or is released, the view shows its background. |
| `contentFit` | `'contain'` (at first): the whole video at its aspect ratio; `'cover'`: filling the view at its aspect ratio, cropped; `'fill'`: stretched to the view. |

Without a size in its style, a `VideoView` is as large as the video once its player shows a frame,
and as tall as the video's aspect ratio makes the width it has. It takes
[View's props](https://reactnative.dev/docs/view#props), and is an image to assistive technologies,
which its `accessibilityLabel` describes.
