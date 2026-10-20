# React Native GTK

React Native for Linux, rendered with GTK 4.

`@melix99/react-native-gtk` is an [out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms),
like React Native for Windows: an app adds it as a dependency next to `react-native`, and
`react-native bundle --platform gtk` builds that app for Linux. It is not a fork. Upstream React
Native is used as is: its JavaScript from npm, and its C++ core (Fabric, Yoga, TurboModules,
Hermes and the generic `ReactCxxPlatform` host) from a pinned git submodule.

## Status

Early scaffolding, targeting React Native 0.88.

- [x] Metro bundles apps for `--platform gtk`, with `Platform.OS === 'gtk'`
- [x] Native host builds React Native's C++ core and Hermes, and runs an app bundle
- [x] Host renders views in a GTK window: backgrounds, borders, rounded corners, box shadows, clipping, opacity, transforms
- [x] Text, measured and drawn with Pango
- [x] `Image`: network, file, bundled and data URIs, decoded in a sandbox by glycin; `resizeMode`, `tintColor`, `blurRadius`, load events, `Image.getSize` and `prefetch`
- [x] Touch input: mouse clicks and touchscreen presses reach `Pressable` and other touchables
- [x] `ScrollView` and `FlatList`, scrolling with the mouse wheel, touchpad, touch and scrollbars
- [x] `TextInput`, single-line and multiline, with keyboard focus
- [x] `Animated` with the native driver, from React Native's C++ Animated, on the window's frames
- [x] Hover (`onHoverIn`, `onHoverOut`, pointer enter, leave, over, out and move) and the `cursor` style
- [x] Loading from Metro, with reload, Fast Refresh and the debugger; `fetch` and WebSockets
- [x] LogBox, the loading banner and the paused-in-debugger bar, in development builds
- [x] Pointer down, up, cancel and click events, from the mouse, pens and touch
- [x] Keyboard focus: `focusable` views, Tab order, `onFocus` and `onBlur`, Enter and Space to press
- [ ] Key events (`onKeyDown`, `onKeyUp`), once React Native releases them
- [x] `Switch` and `ActivityIndicator`, as GTK's switch and spinner
- [x] `Dimensions`, `PixelRatio` and `AppState`, from the window, updated as it changes
- [x] `Appearance` and `useColorScheme`, `Alert` and `Linking`
- [x] Adwaita apps (`@melix99/react-native-adwaita`): libadwaita's style and color scheme
- [ ] Core components, accessibility, native modules, Adwaita's components
- [x] Native packages: an app's `gtk/` project (`init-gtk`), which links them (`autolink-gtk`), with codegen for their modules
- [ ] `run-gtk` command, native components in packages, packaging

## Layout

| Path | Contents |
| --- | --- |
| `packages/react-native-gtk` | The npm package: the `gtk` JavaScript variants and the C++ host |
| `packages/react-native-gtk/overrides.json` | Upstream files reused or patched as `.gtk.js` variants, and the upstream base of each hand-written one |
| `packages/react-native-gtk/src-gtk` | Hand-written `.gtk.js` files, overlaid on react-native's JavaScript (none so far) |
| `packages/react-native-gtk/host` | The native host (C++20, CMake, GTK 4) |
| `packages/react-native-gtk/host/platform` | GTK implementations of ReactCommon's platform-specific parts, such as text layout |
| `packages/react-native-gtk/cli` | The CLI's `gtk` platform: `init-gtk`, and `autolink-gtk`, which links native packages into an app's `gtk/` project, made from `template/` |
| `packages/react-native-adwaita` | The Adwaita package: makes the app a libadwaita app |
| `apps/playground` | Demo app, for trying features by hand |
| `apps/tests` | Screenshot tests of the host: one screen per feature, and the runner, with a `gtk/` project linking the tests' package in `test-package/` |
| `apps/website` | The website and docs (Astro, Starlight), with the [native extensions design](apps/website/src/content/docs/architecture/native-extensions.md) |
| `vendor/react-native` | Upstream React Native, pinned to the release this branch targets |

## Quick start

On Fedora, with Node 22.18 or newer and `corepack enable` for pnpm:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libadwaita-devel libsoup3-devel \
  glycin-devel glycin-gtk4-devel openssl-devel libatomic libicu-devel readline-devel python3

git submodule update --init --depth 1   # upstream React Native's C++
pnpm install                            # also generates the platform's JavaScript
pnpm build:host                         # the first build takes a while

pnpm start                              # Metro, in its own terminal
./build/host/rngtk-host Playground      # runs the playground app from Metro
```

## Documentation

The docs cover set-up, running apps, the screenshot tests and the architecture in detail. Read
them in [`apps/website/src/content/docs`](apps/website/src/content/docs), or browse them with
`pnpm docs:dev`.

## License

MIT
