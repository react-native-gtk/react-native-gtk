# React Native GTK

React Native for Linux, rendered with GTK 4.

`@melix99/react-native-gtk` is an [out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms),
like React Native for Windows rather than a fork: an app adds it next to `react-native`, and
runs on Linux with `Platform.OS === 'gtk'`, with React Native's JavaScript and C++ core
(Fabric, Hermes, TurboModules) as upstream ships them. Every view is a GTK widget drawn with
GSK, text is laid out with Pango, and inputs, switches and scroll views are GTK's own widgets.

![Images in every resize mode, tinted, blurred and loaded over the network](apps/tests/references/images.png)

## Status

Early development, targeting React Native 0.88. Views, text, images, `TextInput`, `ScrollView`,
touch, pointer and keyboard input, `Animated`, Metro with Fast Refresh and DevTools, and native
packages work; accessibility, `Modal` and packaging do not yet.
[`support.json`](apps/website/src/data/support.json) lists what works, component by component,
and the [roadmap](apps/website/src/content/docs/getting-started/roadmap.md) what comes next.

## Using it in an app

The package is not published yet. Once it is, an app will:

1. add `@melix99/react-native-gtk` next to `react-native`;
2. run `npx react-native init-gtk`, which adds `gtk/`, the app's native project, as `android/`
   and `ios/` are for the other platforms;
3. build it with CMake, which links the app's native packages, and run it.

The [native packages guide](apps/website/src/content/docs/guides/native-packages.md) describes
`gtk/` and how to write packages. Until the host is prebuilt, an app's build compiles React
Native's C++ from its sources, as this repository's does.

## Working on it

It needs GTK 4.24 or newer (GNOME 51, Fedora 45). On Fedora, with Node 22.18 or newer and
`corepack enable` for pnpm:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libadwaita-devel libsoup3-devel \
  glycin-devel glycin-gtk4-devel openssl-devel libatomic libicu-devel readline-devel python3

git submodule update --init --depth 1   # React Native's C++ sources
pnpm install                            # also generates the platform's JavaScript
pnpm build:host                         # the first build takes a while

pnpm start                              # Metro, in its own terminal
./build/host/rngtk-host Playground      # runs the playground app from Metro
```

## Documentation

The docs, in [`apps/website/src/content/docs`](apps/website/src/content/docs), cover setting
up, running apps, native packages, the Adwaita package, the screenshot tests,
[contributing](apps/website/src/content/docs/guides/contributing.md) and the
[architecture](apps/website/src/content/docs/architecture/overview.md). Browse them with
`pnpm docs:dev`.

## License

MIT
