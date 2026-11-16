# React Native GTK

Build Linux apps with React Native: add Linux to a cross-platform app, or build a GTK or a
GNOME app.

React Native GTK is an [out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms),
like React Native for Windows rather than a fork: apps run on Linux with
`Platform.OS === 'gtk'`, with React Native's JavaScript and C++ core (Fabric, Hermes,
TurboModules) as upstream ships them. Every view is a GTK widget drawn with GSK, text is laid
out with Pango, and inputs, switches and scroll views are GTK's own widgets.

![Images in every resize mode, tinted, blurred and loaded over the network](apps/tests/references/images.png)

## Three kinds of apps

- **Cross-platform apps** add Linux next to Android and iOS, with `@react-native-gtk/gtk`, the
  platform.
- **GTK apps** are Linux apps that fit any desktop: the same platform, with GTK's own
  components as they come.
- **GNOME apps** also add `@react-native-gtk/adwaita`, for libadwaita's style and, as they
  come, its components.

| Package | Purpose |
| --- | --- |
| [`@react-native-gtk/gtk`](packages/gtk) | The platform: React Native rendered with GTK 4 |
| [`@react-native-gtk/adwaita`](packages/adwaita) | Makes the app a GNOME app, with libadwaita |
| [`@react-native-gtk/adwaita-navigation`](packages/adwaita-navigation) | React Navigation's navigators on libadwaita's widgets |
| [`@react-native-gtk/icons`](packages/icons) | GNOME's symbolic icons, as components that follow the theme |
| [`@react-native-gtk/file-system`](packages/file-system) | Files and directories: reading, writing, copying and moving them, in the app's own directories and elsewhere |
| [`@react-native-gtk/router`](packages/router) | File-based routing on those navigators, with Expo Router's conventions |

## Status

Early development, targeting React Native 0.88. Views, text, images, `TextInput`, `ScrollView`,
touch, pointer and keyboard input, `Animated`, `Modal`, accessibility, Metro with Fast Refresh
and DevTools, and native packages work; packaging does not yet.
[`support.json`](apps/website/src/data/support.json) lists what works, component by component,
and the [roadmap](apps/website/src/content/docs/getting-started/roadmap.md) what comes next.

## Using it in an app

The packages are not published yet. Once they are, an app will:

1. add `@react-native-gtk/gtk` next to `react-native`, and `@react-native-gtk/adwaita` for a
   GNOME app;
2. run `npx react-native init-gtk`, which adds `gtk/`, the app's native project, as `android/`
   and `ios/` are for the other platforms;
3. build it with CMake, which links the app's native packages, and run it.

The [native packages guide](apps/website/src/content/docs/guides/native-packages.md) describes
`gtk/` and how to write packages. An app's build uses a prebuilt host, and compiles only the app's
own code. This repository's build compiles the host from its sources.

## Working on it

It needs GTK 4.24 or newer (GNOME 51, Fedora 45). On Fedora, with Node 22.18 or newer and
`corepack enable` for pnpm:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libadwaita-devel libsoup3-devel \
  glycin-devel glycin-gtk4-devel wayland-devel libatomic libicu-devel readline-devel python3

pnpm install                            # also generates the platform's JavaScript
pnpm build:host                         # the first build takes a while

pnpm start                              # Metro, in its own terminal
./build/host/playground/bin/Playground # runs the playground app from Metro
```

## Documentation

The docs, in [`apps/website/src/content/docs`](apps/website/src/content/docs), cover setting
up, running apps, native packages, the Adwaita package, the screenshot tests,
[contributing](apps/website/src/content/docs/guides/contributing.md) and the
[architecture](apps/website/src/content/docs/architecture/overview.md). Browse them with
`pnpm docs:dev`.

## License

MIT
