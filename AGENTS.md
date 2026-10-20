# React Native GTK

An out-of-tree React Native platform for Linux, rendered with GTK 4. Published as
`@melix99/react-native-gtk`, with `Platform.OS === 'gtk'`. It is not a fork of React Native:
never copy upstream code except through the mechanisms below.

## How the platform plugs into React Native

- **JavaScript.** `packages/react-native-gtk/react-native.config.js` registers the `gtk` platform with
  `npmPackageName`. When bundling for `gtk`, the CLI rewrites every `react-native` and
  `react-native/*` import to this package, so the package has to hold a full copy of react-native's
  JavaScript. `scripts/sync-react-native.mts` builds that copy from the installed `react-native`
  package (it runs on `pnpm install`), then adds the `.gtk.js` variants:
  - files in `src-gtk/`, written by hand;
  - `copies` in `overrides.json`, upstream `.android.js` or `.ios.js` files reused unchanged;
  - `patches` in `overrides.json`, upstream files with exact text replacements, such as
    `Platform.android.js` with `OS: 'gtk'`, or `TextInput.js`, which has no platform variants.
    Each replacement must match its `count`, so an upstream change to a patched line fails the
    sync. Prefer a patch over a copy of a whole file.

  `index.js`, `Libraries/` and `src/` in the package are generated and git-ignored. Never edit them.
- **C++.** The host in `packages/react-native-gtk/host` builds on upstream's `ReactCxxPlatform`
  (`vendor/react-native/packages/react-native/ReactCxxPlatform`): `ReactHost` runs React Native,
  and the GTK backend implements `IMountingManager` (`react/renderer/uimanager/IMountingManager.h`).
  Upstream's Fantom test runner (`vendor/react-native/private/react-native-fantom/tester`) is the
  reference for building ReactCommon and ReactCxxPlatform with CMake on Linux.
  - `host/cmake/Dependencies.cmake` does what upstream's Gradle tasks do: downloads the pinned
    third-party libraries and Hermes, prepares them, and runs codegen. Archive hashes are pinned
    there; update them together with the versions. The libraries build with ReactAndroid's CMake
    files, which the npm package ships, or with the host's own (`host/cmake/third-party`) where
    ReactAndroid's need the Android NDK (boost, folly) or do not exist (nlohmann_json). Update
    those with the versions too. Never build from Fantom's or other files under upstream's
    `private/`: they are not published and can change without notice.
  - `host/cmake/ReactNative.cmake` adds the upstream modules, following Fantom's list.
  - `host/platform` holds the GTK versions of ReactCommon's platform-specific parts, laid out
    like ReactCommon's `platform/<name>` directories. To replace one, drop the upstream module
    from `ReactNative.cmake` and define a target with the same name that builds its shared
    sources with ours, as done for `react_renderer_textlayoutmanager`. Never edit upstream.
  - Text is measured and drawn with the same Pango layout (`TextLayoutManager::createLayout`),
    so measurement and drawing cannot disagree. Keep it that way.
  - The host is a library, `rngtk::host`, as designed in `architecture/native-extensions.md`.
    Its public API, what native packages build on, is in `host/include/rngtk`: `Package`, with
    its native components (`ComponentRegistry`, `ComponentView`, and `View.h`, what component
    views do with the view widget), its native modules and its `ApplicationConfig` hooks, and
    `runHost`, with React Native's own C++ API. The built-in components use the same API.
    Everything in `host/src` is private. Add to `Package` and
    `ApplicationConfig` as packages need it; each hook is exclusive, and `Packages.cpp`
    reports two packages setting one.
  - Apps link native packages into their own CMake project, `gtk/`, made from
    `template/gtk` by `react-native init-gtk`. When it is configured, it runs
    `react-native autolink-gtk` (`cli/autolink.js`), which writes `autolinking.cmake`: the
    host, and for each dependency with `dependency.platforms.gtk` in its
    `react-native.config.js` (`cli/config.js`), its codegen library, generated as on Android
    and built by `rngtk_add_codegen_library` (`host/cmake/Packages.cmake`), and its CMake
    project. The CLI's code is plain CommonJS, as Node strips no types under `node_modules`.
  - The host's own build (`pnpm build:host`), as the top-level project, also builds
    `rngtk-host`, with no packages, `rngtk-adwaita-host`, and the playground's and the tests
    app's `gtk/` projects; the tests app's links the tests' package
    (`apps/tests/test-package`, a module and a component). Built as part of an app, it builds the library
    only, and installs its shared libraries (Hermes and JSI) with the app.
  - `runHost` runs an `App`: its name, title and application ID from `app.json`, which
    `autolink-gtk` writes into `linkedApp()`, and its bundle, which the template's release
    builds put in `share/<app>`, next to `bin/`. The command line overrides the name and the
    source. `rngtk-host` runs an empty `App`, so the command line names the app.
  - `packages/react-native-adwaita` is the Adwaita package: an `AdwApplication`, and the color
    scheme through libadwaita's style manager, which sets GTK's setting itself, so never set
    `gtk-interface-color-scheme` in an Adwaita app. Its API is capped at libadwaita 1.10, as
    the host's.
  - Development builds (Debug, `RNGTK_DEV`, as iOS's `RCT_DEV`) show what React Native shows
    while developing, as Android and iOS do (`devsupport/`): LogBox, in a surface of its own
    over the app's, which starts while LogBox shows (`LogBoxSurface`, as Android's
    `LogBoxDialogSurfaceDelegate`), and ReactCxxPlatform's `IDevUIDelegate` (`DevUI`): the
    loading banner, in the colors `DevLoadingView` asks, and the bar while DevTools pauses
    the app. They add their widgets over the surface (`AppWindow::addOverlay`). Release builds
    build none of them.
  - `host/src` is grouped as iOS groups its sources, with includes written from `src`:
    `mounting/` (the mounting manager, the view widget, its drawing in `ViewDrawing.cpp`, one
    function per layer as Android's drawables, and props conversions), `components/`,
    `modules/` (native modules and their provider), `network/`, `images/` and `input/`. At
    the top: `main.cpp` (the application's lifecycle), `AppWindow`, `ReactHostFactory`,
    `Options`, `WindowState` and `MainThread`. Keep each file to one job: a component's code
    goes in its component view, never in the view widget or the mounting manager.
  - Components register in `ComponentRegistry`: a descriptor for the shadow tree and, when a
    plain view is not enough, a `ComponentView` (`host/src/components/`), the counterpart of
    iOS's component views and Android's view managers. It adds content to the instance's view,
    a GTK widget (`setViewNativeChild`) or its own drawing (`snapshotContent`, as iOS's
    `drawRect`, between the view's background and its children), picks where a touch's events
    go (`touchEventEmitterAtPoint`, as iOS's: a paragraph sends them to the nested Text under
    the point, while the target stays its view), runs commands, and decides where React children go (`mountChild`, as ScrollView puts its
    content in its viewport). It gets each mount's changes as iOS's component views do
    (`RCTMountingManager.mm`): every part when the view is inserted, only the changed ones on
    an update, through `updateProps`, `updateState` and `updateLayoutMetrics` with the old
    values, then `finalizeUpdates`. The base class keeps the props, event emitter and layout
    metrics; a component keeps only what is its own, such as the state it follows.
    `GtkMountingManager` applies what every view has, and keeps no code for any one
    component. Nor does the view widget: hit testing finds views inside any GTK
    widget a component adds, and a view inside one measures as its frame. The built-in components register in `BuiltInComponents.cpp`.
  - Images follow Fabric's design, as on iOS: the shadow node picks a source and asks the image
    manager (`host/platform/.../imagemanager`, replacing ReactCommon's placeholder), which loads
    with the host's `GtkImageLoader` (`ImageLoader.cpp`, through the context container). The
    mounting layer's `ImageComponentView` observes the request in the node's state, sends the load
    events and draws the texture. The same loader serves ReactCxxPlatform's
    `ImageLoaderModule` (`Image.getSize`, `prefetch`, `queryCache`).
  - `Switch` and `ActivityIndicator` use the components JavaScript picks off Android, iOS's:
    upstream's `AppleSwitchShadowNode.h`, sized like a `GtkSwitch`
    (`host/platform/.../switch`), and the codegen `ActivityIndicatorView`. Their component views
    drive a `GtkSwitch` and a `GtkSpinner`, styled through `WidgetStyle.h`, never per-widget
    style providers.
  - Decode images with glycin (`glycin-2`, and `glycin-gtk4-2` for textures), which sandboxes its
    loaders. Never use gdk-pixbuf, or GTK's loaders built on it such as
    `gdk_texture_new_from_bytes`: GTK 5 is expected to drop it.
  - React Native resolves bundled assets next to the script `SourceCode` reports, in iOS's layout
    (`--assets-dest` is the bundle's directory). ReactCxxPlatform reports no script for a bundle
    file, so the host provides `SourceCodeModule` with the bundle's file URI.
  - Build with Clang only. Upstream compiles with `-Werror` and does not build with GCC.
  - The host's own code compiles with GTK's, GLib's and libsoup's version macros capped at the
    versions it requires (`RNGTK_LIBRARY_VERSION_DEFINITIONS` in `CMakeLists.txt`), so neither
    deprecated nor newer API builds. Raise them together with `pkg_check_modules`.
  - Include upstream's umbrella headers (`<React/Timing.h>`, `<React/FeatureFlags.h>`) where its
    CMake build exports them, and module headers otherwise.
  - React Native calls `IMountingManager` on its JavaScript thread, and on the main thread for
    synchronous commits. Use `runOnMainThread` (`host/src/MainThread.h`) before touching GTK.
    Transactions must mount in the order they were committed: they all go through
    `GtkMountingManager`'s queue, never straight to `applyMount`.
  - React Native delivers events to JavaScript before each main loop iteration waits
    (`observeMainLoop` in `MainThread.h`), as iOS does with a run loop observer. Never drive it
    from a tick callback: that keeps the frame clock, and so the app, awake while idle.
  - `Animated`'s native driver is upstream's C++ Animated (`cxxNativeAnimatedEnabled`), which
    `modules/AnimatedModuleProvider.cpp` provides with new animated nodes for each React
    instance, as a reload replaces the UI manager they update. Its frames come from a tick
    callback on the window, added while an animation runs and removed when it ends. Animated
    props reach views through `GtkMountingManager::synchronouslyUpdateViewOnUIThread`, as on
    iOS.
  - Layout uses the window surface's fractional scale (`gdk_surface_get_scale`), and runs again
    when it changes. `WindowState` holds what `Dimensions`, `PixelRatio` and `AppState` report:
    the window's and screen's sizes, the scale, the font scale from GTK's text scaling
    (`gtk-xft-dpi`), which also scales text, and the window's focus and visibility. The host's
    `DeviceInfoModule` and `AppStateModule` replace ReactCxxPlatform's placeholders.
  - The host's native modules are in `host/src/modules`, listed in `ModuleProviders.cpp`. When
    upstream's JavaScript takes its iOS path on `gtk` (`Linking`, and `Alert` through a patch),
    implement iOS's spec. `Appearance` reports and sets GTK's `gtk-interface-color-scheme`
    (applied from the start since GTK 4.24, the minimum), so GTK's widgets follow the app's scheme. Dialogs and launchers
    take `activeAppWindow()` as their parent.
  - `TextInput` uses upstream's iOS flavor (plain C++), built by `ReactNative.cmake`.
    `TextInputComponentView` follows the iOS implementation's event counting protocol
    (`RCTTextInputComponentView.mm`); keep the two in step. Its editor is a `TextInputEditor`
    (`components/textinput/`), a `GtkText` or a `GtkTextView` behind one interface, as iOS's
    `RCTBackedTextInputViewProtocol`; keep single-line and multiline differences there.
  - Network clients (`HttpClient.cpp`, `WebSocketClient.cpp`) use libsoup on `NetworkThread`,
    never the main loop: React Native waits for some requests synchronously, on the main thread.
    Callbacks run on the network thread, and never after a WebSocket client is destroyed.
  - Upstream C++ that must change before upstream makes it configurable is patched with
    `rngtk_patch_source` in `ReactNative.cmake`, which fails when the patched line changes: today
    only `DevServerHelper.cpp`, which asks Metro for the Android bundle. Keep such patches to a
    line and propose the change upstream.
  - Pointer events follow iOS's `RCTSurfacePointerHandler.mm` (`SurfacePointerHandler`): the
    host sends `pointerdown`, `pointerup` and `pointercancel` for presses, `click` when the
    primary button is released over the pressed view or an ancestor, `pointermove` to the view
    under the pointer, and `pointerleave` when it leaves the surface. Its press gesture is
    grouped with `SurfaceTouchHandler`'s, so both see every press, as iOS's recognizers do.
    React Native's `PointerEventsProcessor` derives enter, leave, over and out from those, for
    every typed `PointerEvent`, and retargets for pointer capture; never send those yourself,
    or views get them twice. It only sends down and up to views that list them, which
    `BaseViewConfig.gtk.js` adds to Android's props through a patch. The host turns on the
    `shouldPressibilityUseW3CPointerEventsForHover` feature flag, so `Pressable` hovers with
    pointer events; React Native's core has no mouse enter and leave events.
  - Keyboard focus follows Android, as designed in `architecture/focus.md`: the GTK view props
    (`host/platform/.../components/view`, replacing `rrc_view`'s `platform/cxx`) add
    `focusable`, which keeps the view from being flattened. The view widget takes the focus,
    which Tab moves as GTK does, by position. It sends `onFocus` and `onBlur`, and a
    pointerless `click` when Enter or Space activates it, which `Pressable` turns into
    `onPress`. Key events and `ref.focus()` on views wait for React Native to release them
    (the `enableKeyEvents` and `enableImperativeFocus` feature flags).
  - `ScrollView` is a `GtkScrolledWindow` inside the view's widget, with the content container in
    its `GtkViewport`, so scrolling behaves like the rest of GTK. `ScrollViewComponentView` owns
    it, as iOS's `RCTScrollViewComponentView` owns its `UIScrollView`.
  - Transforms are part of each view widget's allocation. They are built from React Native's
    transform operations, which are CSS's transform functions as GSK's are, not from its resolved
    matrix: GSK then knows 2D transforms as such, which every renderer draws. Hit testing maps
    points with `gtk_widget_compute_point`, so it follows transforms and scrolling.

## Choosing the base for a `.gtk.js` variant

`ReactCxxPlatform` implements the Android flavour of native module specs (`PlatformConstantsAndroid`,
`ImageLoaderAndroid`, `NetworkingAndroid`). Start from the `.android.js` variant when the module talks
to native code, and from the `.ios.js` no-op stub for Android-only APIs (`ToastAndroid`,
`DrawerLayoutAndroid`). Note that runtime `Platform.OS === 'android'` checks in upstream code take
their non-Android branch on `gtk`.

`processColor` takes Android's branch on `gtk` (a patch): React Native's C++ module specs,
which ReactCxxPlatform implements, take colors as signed 32 bit integers, as Android's do.

When a reused variant needs changes, turn its `copies` entry into a patch. Only when the changes
are too large for a patch, write the file in `src-gtk/` and add a `derived` entry with the
upstream base file and its SHA-256, so upgrades flag upstream changes.

## React Native version

Each branch targets one React Native minor version, set in three places that must agree:
`overrides.json` `baseVersion`, the catalog in `pnpm-workspace.yaml`, which every `package.json`
refers to, and the `vendor/react-native` submodule tag. To upgrade:

1. Bump the versions and move the submodule to the new release tag.
2. `pnpm install`. The sync fails or warns about modules without a `gtk` variant, removed base
   files, changed bases of hand-written files, and new upstream package exports.
3. Review each reported file, then run `pnpm sync --update-hashes`.

Fix problems in upstream code with a pull request to React Native, not with a local patch.

## Tests

`apps/tests` holds the host's screenshot tests: each screen in `screens/` is an app the host runs
by name, and `run.mts` lists the scenarios, with the input the development aids simulate.

- Give each new feature a screen, or extend one, and scenarios for its input. Keep coordinates in
  the screen's comment and lay screens out at fixed positions.
- Scenarios run with `rngtk-host`, or with `host: 'adwaita'` as an Adwaita app, or with
  `host: 'app'` with the tests app's own executable, which links the tests' package. With
  `dev`, they run from Metro, which the runner starts. A scenario lists the errors it causes in
  `expectedErrors`; any other error in the host's log fails it.
- Look at every new or changed reference before committing it: a reference that shows a bug
  makes the bug the expected result.
- References are rendered on Fedora 45 with GTK's Vulkan renderer on Mesa's software driver,
  like CI. Regenerate them with `pnpm test:host --update` only for intended rendering changes.
  GTK's cairo renderer, a fallback for machines without GPU acceleration, is not tested.

## TypeScript

The apps and the workspace's Node scripts are TypeScript; the platform package's JavaScript is
React Native's Flow, copied or patched, and stays so. The CLI's code (`cli/`, and each
package's `react-native.config.js`) is plain CommonJS, which runs from `node_modules`.

- Node runs the scripts (`.mts`, or `.ts` in a module package) as they are, stripping their
  types, so they use only syntax that can be stripped (`erasableSyntaxOnly`): no enums,
  namespaces or parameter properties.
- The apps follow React Native's app template: `@react-native/typescript-config`, and
  TypeScript at the template's version, from the catalog.
- `pnpm typecheck` checks both, as CI does.

## Website and docs

`apps/website` is the project's site and documentation (Astro with Starlight), with GNOME's design
language under the project's own name: never GNOME's logo or branding.

- Document a feature in the same change as its code. Document what is specific to GTK, and
  link to reactnative.dev for React Native's shared API.
- `apps/website/src/data/support.json` lists what works; keep it current.
- The docs' screenshots are the screenshot tests' references, copied at build time, never
  pictures taken by hand.
- Design documents are pages under `architecture/`.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install dependencies and generate the platform package's JavaScript |
| `pnpm typecheck` | Type-check the apps and the Node scripts |
| `pnpm sync` | Regenerate the platform package's JavaScript |
| `pnpm bundle:gtk` | Bundle the playground app for `gtk` into `apps/playground/build/` |
| `pnpm test:host [SCENARIO…]` | Run the screenshot tests in a headless Weston (`dnf install weston adwaita-sans-fonts mesa-vulkan-drivers`). `--update` regenerates the references; failures leave screenshots and diffs in `apps/tests/build/results/` |
| `git ls-files '*.cpp' '*.h' \| xargs clang-format -i` | Format the C++ (CI checks it with `--dry-run --Werror`) |
| `pnpm docs:dev` / `pnpm docs:build` | Preview the website at localhost:4321, or build it into `apps/website/dist/` |
| `pnpm start` | Start Metro for the playground app (`pnpm --filter playground exec react-native start --no-interactive` without a terminal) |
| `pnpm build:host` | Configure the native host the first time, then build it (`cmake --build build/host -- -k 0` to see every failure) |
| `./build/host/rngtk-host Playground` | Run the playground from Metro |
| `./build/host/rngtk-host --bundle=apps/playground/build/index.gtk.bundle Playground` | Run a bundle file, without Metro |
| `./build/host/playground/bin/Playground` | Run the playground with its own executable, from its `gtk/` project and `app.json` |
| `./build/host/rngtk-adwaita-host Playground` | Run the playground as an Adwaita app, with the Adwaita package |
| `npx react-native init-gtk` | Add an app's `gtk/` project, which links its native packages; build it with CMake, as its `CMakeLists.txt` says |
| `RNGTK_SCREENSHOT=out.png [RNGTK_SCREENSHOT_DELAY=<ms>] ./build/host/rngtk-host …` | Save the surface to a PNG after one second (or the given time), then quit. Use it to check rendering |
| `RNGTK_TYPE=<text> RNGTK_HOVER=<x>,<y>[;…] RNGTK_CLICK=<x>,<y>[,<ms>[,<button>]][;<x>,<y>…] RNGTK_FOCUS=<next\|previous\|activate>[;…] RNGTK_SCREENSHOT=out.png ./build/host/rngtk-host …` | Type into the focused text input (a newline presses Return), then move the pointer through points, then click points one after the other, then move the focus as Tab and Shift+Tab do or activate it as Return does, then take the screenshot. Use it to check input. Implemented in `host/src/DevelopmentAids.cpp`, in development (Debug) builds only |
