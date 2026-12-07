---
title: Video
description: Play videos and sounds, with GStreamer.
---

`@react-native-gtk/video` plays videos with [GStreamer](https://gstreamer.freedesktop.org/), as
GNOME's own video player does.

```sh
npm install @react-native-gtk/video
```

```tsx
import {useVideoPlayer, VideoView} from '@react-native-gtk/video';

function Clip({uri}: {uri: string}) {
  const player = useVideoPlayer(uri, player => player.play());
  return <VideoView player={player} style={{width: 320}} />;
}
```

`useVideoPlayer` creates a player, which plays while the component is mounted. A `VideoView` shows
it. The source is a URL, a file, or a `require`d asset.

## Players and views

A player plays the video, and a view shows it. They're apart, so a player can load before anything
shows it, show in several views, and move from one to another without loading again, as a video
in a chat opens in a media viewer.

```tsx
player.play();
player.pause();
player.seek(30);
player.muted = true;
player.loop = true;
```

A player plays until it pauses, whether a view shows it or not, so pause what you don't show. A
player that outlives its component comes from `createVideoPlayer`, and lives until its `release()`.
[The API reference](/api/video/) has every method.

## State

`useVideoPlayerState` renders the component again as what it reads of the player's state changes:

```tsx
const playing = useVideoPlayerState(player, state => state.playing);
const currentTime = useVideoPlayerState(player, state => state.currentTime);

<Button
  title={playing ? 'Pause' : 'Play'}
  onPress={() => (playing ? player.pause() : player.play())}
/>
```

Read only what the component shows, so one that shows whether a player plays doesn't render each
time its time changes. The state also has its `status`, `error`, `ended`, `duration` and
`naturalSize`.

## Formats

GNOME's runtime plays open formats, such as WebM's VP8, VP9 and AV1. Flatpak installs the codecs
of H.264, H.265 and AAC with it, so the app's Flatpak needs nothing more. The package asks for
the sound server's permission.

Outside Flatpak, the system needs GStreamer 1.28 or later with GstPlay (on Fedora,
`gstreamer1-plugins-bad-free-devel`), its GTK 4 plugin (`gstreamer1-plugin-gtk4`), and the
decoders the videos use.
