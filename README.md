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
- [x] Hover (`onHoverIn`, `onHoverOut`, pointer enter, leave, over, out and move) and the `cursor` style
- [x] Loading from Metro, with reload, Fast Refresh and the debugger; `fetch` and WebSockets
- [ ] Pointer down, up and click events, and keyboard events outside text inputs
- [x] `Switch` and `ActivityIndicator`, as GTK's switch and spinner
- [ ] Core components, accessibility, native modules
- [ ] `run-gtk` command, third-party native modules, packaging

## Layout

| Path | Contents |
| --- | --- |
| `packages/react-native-gtk` | The npm package: the `gtk` JavaScript variants and the C++ host |
| `packages/react-native-gtk/overrides.json` | Upstream files reused or patched as `.gtk.js` variants, and the upstream base of each hand-written one |
| `packages/react-native-gtk/src-gtk` | Hand-written `.gtk.js` files, overlaid on react-native's JavaScript (none so far) |
| `packages/react-native-gtk/host` | The native host (C++20, CMake, GTK 4) |
| `packages/react-native-gtk/host/platform` | GTK implementations of ReactCommon's platform-specific parts, such as text layout |
| `apps/playground` | Demo app, for trying features by hand |
| `apps/tests` | Screenshot tests of the host: one screen per feature, and the runner |
| `apps/website` | The website and docs (Astro, Starlight), with the [native extensions design](apps/website/src/content/docs/architecture/native-extensions.md) |
| `vendor/react-native` | Upstream React Native, pinned to the release this branch targets |

## Development

Requirements: Node 22.18 or newer, and pnpm, which `corepack enable` provides at the version
the project pins. To build the host: Clang (React Native's C++ does
not build with GCC), CMake 3.25 or newer, Ninja, GTK 4.14 or newer, libsoup 3, glycin 2,
OpenSSL, and Python 3 for Hermes. On Fedora:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libsoup3-devel glycin-devel glycin-gtk4-devel openssl-devel libatomic libicu-devel readline-devel python3
```

The first configure downloads React Native's third-party C++ libraries and Hermes (about
200 MB) into `build/host/downloads`. The first build compiles all of them.

```sh
git submodule update --init --depth 1   # upstream React Native
pnpm install                            # also generates the platform package's JavaScript

CC=clang CXX=clang++ cmake -S packages/react-native-gtk/host -B build/host -G Ninja
cmake --build build/host

pnpm start                              # Metro, in its own terminal
./build/host/rngtk-host Playground      # loads the app from Metro
```

Loaded from Metro, the app reloads when you press `r` in Metro's terminal, picks up code
changes with Fast Refresh, and opens React Native DevTools when you press `j`. To run a bundle
file instead, without Metro:

```sh
pnpm bundle:gtk                         # writes apps/playground/build/index.gtk.bundle
./build/host/rngtk-host --bundle=apps/playground/build/index.gtk.bundle Playground
```

`rngtk-host --help` lists the options, such as Metro's address.

Development aids check the host without a person at the screen. After the app opens, they type,
then hover, then click, then take the screenshot:

- `RNGTK_TYPE=<text>` types the text into the focused text input. A newline presses Return.
- `RNGTK_HOVER=<x>,<y>[;<x>,<y>...]` moves the mouse pointer to those points of the app, one
  after the other, and leaves it on the last.
- `RNGTK_CLICK=<x>,<y>[,<milliseconds>][;<x>,<y>...]` clicks those points of the app one after
  the other, after it opens. Each press lasts the given time (100 by default).
- `RNGTK_SCREENSHOT=<file.png>` saves the app's surface to that file once it has settled, then
  quits. `RNGTK_SCREENSHOT_DELAY=<milliseconds>` takes it at another time.

## Tests

`pnpm test:host` runs each screen of `apps/tests` in the host, simulates input with the
development aids, and compares the screenshot with the reference in `apps/tests/references`. The
host runs in a headless Weston with one font, fixed GTK settings and GTK's Vulkan renderer on
Mesa's software driver, so results depend on neither your desktop nor your GPU. It needs Weston,
the Adwaita Sans font and Mesa's Vulkan drivers:

```sh
sudo dnf install weston adwaita-sans-fonts mesa-vulkan-drivers
pnpm test:host                          # all scenarios
pnpm test:host text-input hover         # some of them
```

A failed scenario leaves its screenshot, a diff image (differing pixels in red) and the host's
log in `apps/tests/build/results/`. After an intended change in rendering, regenerate the
references with `pnpm test:host --update` and review each changed image before committing it.
References are made on Fedora 44, like CI; other distributions render text slightly differently.

C++ follows React Native's style, in `.clang-format`. Check it with
`git ls-files '*.cpp' '*.h' | xargs clang-format --dry-run --Werror` (from `clang-tools-extra`),
or format with `-i`.

CI (`.github/workflows/ci.yml`) checks the formatting, builds the host and runs the tests in a
Fedora 44 container, on every push to `main` and every pull request.

## License

MIT
