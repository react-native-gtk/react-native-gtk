<div align="center">

<img src="apps/website/public/favicon.svg" width="80" alt="" />

# React Native GTK

**Native Linux apps, with React Native**

Write React and TypeScript. Ship GTK 4 and libadwaita apps that feel right at home on GNOME.<br />
No browser and no webview inside.

[Website](https://react-native-gtk.dev) ·
[Quick Start](https://react-native-gtk.dev/getting-started/quick-start/) ·
[API](https://react-native-gtk.dev/api/gtk/) ·
[Status](https://react-native-gtk.dev/getting-started/status/) ·
[Discord](https://discord.gg/uAdxth24wA)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/tests/references/router-home-dark.png" />
  <img
    src="apps/tests/references/router-home.png"
    width="800"
    alt="A music app built with React Native GTK: a sidebar of albums, artists, songs and playlists beside two rows of colorful album covers, above a playback bar"
  />
</picture>

</div>

## Get Started

You need Node.js and [Flatpak](https://flatpak.org/setup/), on x86_64. Then:

```sh
npx create-react-native-gtk@latest
cd my-app
npm run gtk
```

Edit a file in `app/`, and Fast Refresh shows the change at once. The
[Quick Start](https://react-native-gtk.dev/getting-started/quick-start/) says what to do next. To
add Linux to an app you already have, see
[Native Packages](https://react-native-gtk.dev/guides/native-packages/).

## What You Get

- **Real widgets, not a webview.** Every view is a GTK widget, and scroll views, inputs, switches
  and buttons are GTK's own.
- **GNOME's look, or your own.** Build from GTK's and libadwaita's widgets, or design with React
  Native's.
- **The React Native you know.** An
  [out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms), not a fork:
  `Platform.OS === 'gtk'`, with Fabric, Hermes, TurboModules, Fast Refresh and DevTools.
- **File-based routing**, with Expo Router's conventions.
- **Ready for agents.** An agent can run your app on a desktop of its own, see it, click and type.
- **Flatpak first.** One command builds a bundle you can share.

## Packages

| Package | What it's for |
| --- | --- |
| [`@react-native-gtk/gtk`](packages/gtk) | The platform: React Native rendered with GTK 4 |
| [`@react-native-gtk/widgets`](packages/widgets) | GTK's and libadwaita's widgets |
| [`@react-native-gtk/navigation`](packages/navigation) | React Navigation's navigators on them |
| [`@react-native-gtk/router`](packages/router) | File-based routing on those navigators |
| [`@react-native-gtk/icons`](packages/icons) | GNOME's symbolic icons |
| [`@react-native-gtk/clipboard`](packages/clipboard) | The clipboard |
| [`@react-native-gtk/file-system`](packages/file-system) | Files, directories and the file dialog |
| [`@react-native-gtk/notifications`](packages/notifications) | The desktop's notifications |
| [`@react-native-gtk/sqlite`](packages/sqlite) | SQLite databases and a key-value store |
| [`@react-native-gtk/video`](packages/video) | Video, played with GStreamer |
| [`@react-native-gtk/jest-preset`](packages/jest-preset) | Jest config for apps, with the packages' mocks |

## Status

React Native GTK is in early development. See
[what doesn't work yet](https://react-native-gtk.dev/getting-started/status/).

## Contributing

Feedback and [bug reports](https://github.com/react-native-gtk/react-native-gtk/issues) are what
helps most right now. Code contributions wait until there's time to review them. Ask questions,
suggest ideas and share what you build in
[Discussions](https://github.com/react-native-gtk/react-native-gtk/discussions), and chat on
[Discord](https://discord.gg/uAdxth24wA).

To build the repository itself, start with
[contributing](https://react-native-gtk.dev/contributing/).

## License

[MIT](LICENSE)
