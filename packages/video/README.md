# @react-native-gtk/video

Video for [React Native GTK](https://react-native-gtk.dev) apps, played with
[GStreamer](https://gstreamer.freedesktop.org/).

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

- [Video](https://react-native-gtk.dev/guides/video/)
- [API reference](https://react-native-gtk.dev/api/video/)

## License

MIT
