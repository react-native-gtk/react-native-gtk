# React Native GTK

Build native Linux apps with React Native, rendered with GTK 4. What doesn't work yet, and what
won't be done, is in `getting-started/status.md`, in the docs. New apps default to libadwaita, its
navigation and file-based routing.

Its packages, under the `@react-native-gtk` scope: `@react-native-gtk/gtk`, the out-of-tree
platform (`Platform.OS === 'gtk'`), which every app uses, `@react-native-gtk/widgets`, GTK's and
libadwaita's widgets, `@react-native-gtk/navigation`, React Navigation's navigators on them,
`@react-native-gtk/icons`, GNOME's symbolic icons, `@react-native-gtk/clipboard`, the clipboard,
`@react-native-gtk/file-system`, files and directories, `@react-native-gtk/notifications`, the
desktop's notifications, `@react-native-gtk/sqlite`, SQLite databases and a key-value store,
`@react-native-gtk/video`, video, `@react-native-gtk/router`, file-based routing on them, and
`@react-native-gtk/jest-preset`, apps' Jest config, with each package's mocks. React Native's API,
and what a desktop app has beyond it that shows no widget of its own, such as its windows and
shortcuts, belongs in `gtk`; whatever an app shows as a GTK or libadwaita widget, in `widgets`,
even what every desktop app needs, such as a context menu (`architecture/native-extensions.md`).

How it works is documented in `apps/website/src/content/docs/contributing`: read
`architecture/overview.md` and `architecture/host.md` before changing the host
(`architecture/focus.md` for keyboard focus, `architecture/accessibility.md` for
accessibility), `architecture/native-extensions.md` before changing the public API or packages,
`index.md` before changing the JavaScript variants or upgrading React Native, and `testing.md`
for the screenshot tests' scenarios and the development aids. The docs' other pages are for apps.

## Map

| Path | Contents |
| --- | --- |
| `packages/gtk/overrides.json`, `overrides/`, `resolver.js` | The `.gtk.js` variants that take the place of react-native's modules on gtk, which Metro (`metro-config`, `withGtk`) and Jest resolve from the app's react-native: files of the platform's own, and patches of upstream's, which the sync writes (`patched/`), as it does react-native's types with gtk's patches (`types/`), which apps' TypeScript takes through `typescript-config.json` |
| `packages/gtk/cli`, `template/` | The CLI's `gtk` platform: `run-gtk`, `build-gtk`, `drive-gtk`, `init-gtk`, which sets an app up with its application ID and a metainfo to start from, and `generate-gtk`, which writes what an app's build generates from its `app.json` and its dependencies (autolinking, its launcher and D-Bus service), and the app's `AGENTS.md` section |
| `packages/gtk/host` | The native host: `include/rngtk` (public API), `src` (private), `platform` (GTK versions of ReactCommon's platform code), `cmake`, and `app`, the CMake project that builds every app, which has no native project of its own |
| `packages/create-react-native-gtk` | `npx create-react-native-gtk@latest`, and the new app's template |
| `packages/host-linux-x64`, `packages/gtk/scripts/build-prebuilt.mts` | The prebuilt host apps use rather than compiling it (`contributing/index.md`) |
| `packages/gtk/src` | What a desktop app has beyond React Native's API, which `@react-native-gtk/gtk` (`index.ts`) exports for apps: `AppWindow` and `Shortcuts`. What only packages use keeps a path of its own: `slot` (`Slot.tsx`) and `entry` (`entryComponent.ts`) |
| `packages/widgets` | GTK's and libadwaita's widgets: their components (`src`), with `Svg` and what gives the package icons (`icons.ts`), which `@react-native-gtk/widgets/icons` exports for `@react-native-gtk/icons`, and their native code (`gtk`) |
| `packages/navigation` | React Navigation's navigators on the widgets package's components, in JavaScript only |
| `packages/icons` | GNOME's symbolic icons, in JavaScript only: compiled GResources `scripts/generate.mts` generates from its Icon Development Kit, and the Babel plugin that keeps only those an app uses |
| `packages/clipboard` | The clipboard: copying and pasting text, on GDK's clipboard |
| `packages/file-system` | Files and directories: the app's own directories, reading, writing, copying and moving files, and the file dialog |
| `packages/notifications` | The desktop's notifications, through its Notification portal (libportal) |
| `packages/sqlite` | SQLite databases, in the app's data directory, on `sqlite3`: a connection each, which runs one statement at a time on any thread, and the JavaScript that queues their statements and runs transactions and migrations; and the key-value store (`kv-store`), a table of its own |
| `packages/video` | Video, played with GStreamer: players, and the views that show them |
| `packages/router` | File-based routing on those navigators, with Expo Router's conventions |
| `packages/jest-preset` | Apps' Jest preset, on React Native's, which loads each package's mocks (`<package>/jest/setup.js`), and the repository's Jest tests: the mocks' (`<package>/jest/test`) and the app template's |
| `apps/tests` | The screenshot tests: their app, with the tests' native package, their scenarios (`apps/tests/scenarios`, an area in each file), and the harness that runs them (`apps/tests/harness`) |
| `apps/benchmarks` | The benchmarks, of a release build: their app, whose frames the automation tool's profiler measures, on its compositor or on Mutter (`contributing/testing.md`) |
| `packages/automation` | The automation tool: one Rust binary on a headless compositor of its own (Smithay), which runs an app on a desktop of its own, or on the machine's Mutter, headless, for the benchmarks, drives it with real input, reads its screenshots and accessibility trees, and answers the desktop's portal (`src/portal`), driven through its JSON protocol (`src/protocol.rs`, in TypeScript in `protocol.ts`), on standard input and output, as the screenshot tests' harness does, or on a session's socket; and its client, in TypeScript (`cli`): the protocol's client, and `drive-gtk`'s commands, for agents |
| `packages/automation-linux-x64`, `packages/automation/scripts/build-prebuilt.mts` | The automation tool built in GNOME's SDK, which apps' sessions run there |
| `CMakeLists.txt` | The repository's build: the host, and each app, built by `packages/gtk/host/app` as any app is |
| `apps/website` | The website and docs, with the API reference its build generates from the packages' doc comments (`scripts/reference`) |

## Principles

- What a typical GNOME app needs comes first.
- Prefer a documented limitation to a workaround.
- The first run matters most: creating and running a first app must be fast, and must explain
  what goes wrong.
- Components keep GTK's and libadwaita's names, such as `ListBox` and `HeaderBar`, and icons
  GNOME's.
- Keep styling simple: `StyleSheet` is the styling API, and custom design is built with `View`,
  in the theme's colors through `PlatformColor`.
- Follow React Native's own platforms. For anything the platform implements, find what Android
  and iOS do in the same place (in `node_modules/react-native`, the targeted release), follow
  it, and name things after it.
- Never change upstream code. Fix upstream problems with a pull request to React Native. Until
  then, change JavaScript only through `patches` in `overrides.json`, or a `.gtk.js` variant in
  `packages/gtk/overrides/`, and replace C++ with the host's own, as `platform/` replaces ReactCommon's modules.
- Build on ReactCommon, as Android and iOS do, never on `ReactCxxPlatform`, React Native's
  generic C++ platform: write what is platform-specific the way GTK and GLib do (main loop
  sources, `GCancellable`, libsoup).
- Keep each file to one job. A component's code goes in its component view, never in the view
  widget or the mounting manager.
- Document what is specific to GTK, and link to reactnative.dev for React Native's shared API.

## Rules

JavaScript:

- `patched/` and `types/` in `packages/gtk` are generated by the sync and git-ignored. Never
  edit them.
- Prefer a patch over a copied or hand-written file. A variant in `overrides/` reuses an Android
  or iOS variant (`export {default} from './X.ios'`), or is written for gtk, and is listed in
  `overrides.json` with the SHA-256 of the upstream file it was written from.
- Each native component and module of a package gets its mock in the same change, in
  `<package>/jest/` (`setup.js` registers it, and the preset's `setup.js` lists the package),
  with a test in `<package>/jest/test/`. A component's mock renders what a person perceives:
  the text, role, name and states its accessibility tree reference shows, and what a press does.
- A package's exports, and their props, options and members, have `/** */` doc comments written
  for apps: the API reference is generated from them (`pnpm test:reference`), as
  `contributing/index.md` says, with each component's screenshot from a screen of its own.
  Comments about the implementation stay `//`.
- A variant must call a native module the host provides, with the spec it implements: take
  Android's variant for what the host implements Android's spec for (`Image`,
  `RCTNetworking`), and iOS's for what it implements iOS's spec for (`RCTAlertManager`). For an API GTK has no counterpart for, take the variant that does
  nothing, usually iOS's stub (`ToastAndroid`, `BackHandler`).

The host:

- Build with Clang only. Keep the host's code within the GTK, libadwaita, GLib and libsoup versions
  `RNGTK_LIBRARY_VERSION_DEFINITIONS` caps; raise them with `pkg_check_modules`.
- Hold GLib and GObject references with `g_autoptr` and `g_autofree`, handing one on with
  `g_steal_pointer`, never a manual `g_object_unref` or `g_free` that a throw or an early return
  can skip. A member is released in its destructor with `g_clear_object` or `g_clear_pointer`,
  and a reference a container or a callback's data holds is a `rngtk::GRef`
  (`<rngtk/GRef.h>`). Hand a worker thread what it needs to make its own objects, such as a
  URI, rather than an object to unref there.
- `include/rngtk` is the public API, which the built-in components use as packages do.
  Everything in `src` is private. Add to `Package` only as packages need it.
- Include upstream's umbrella headers (`<React/Timing.h>`, `<React/Utils.h>`) where its
  CMake build exports them, and module headers otherwise.
- What only helps while developing, Metro and the debugger included, builds in development
  (Debug) builds only, under `RNGTK_DEV`, as iOS's `RCT_DEV`. Release builds run a bundle.
- Touch GTK only on the main thread (`runOnMainThread`). Every mounting transaction goes
  through `GtkMountingManager`'s queue, never straight to `applyMount`.
- Never keep the frame clock running while the app is idle: no tick callbacks except while
  something animates.
- The network clients React Native uses run on `NetworkThread`, never the main loop, as React
  Native waits for some requests on the main thread, and never call back after they are
  destroyed. The host's own connections to Metro (`DevServerHelper`), for the bundle, Metro's
  messages and the debugger, run on the main loop, asynchronously.
- `ReactHost` creates and replaces the React instance on the main thread. Nothing on the main
  thread waits for JavaScript: a replaced instance is destroyed on a thread of its own.
- Measure and draw text with the same Pango layout (`TextLayoutManager::createLayout`).
- Decode images with glycin. Never use gdk-pixbuf, or GTK's loaders built on it.
- Never send pointer enter, leave, over or out: React Native derives them.
- Style GTK widgets through `rngtk/WidgetStyle.h`, never with per-widget style providers.
- Never set `gtk-interface-color-scheme`: libadwaita's style manager does. The host and the
  widgets package are capped at libadwaita 1.10.
- Where upstream's JavaScript takes its iOS path on `gtk` (`Linking`, `Alert`), implement iOS's
  module spec. Dialogs and launchers take `activeAppWindow()` as their parent.
- Keep `TextInputComponentView` in step with iOS's event counting
  (`RCTTextInputComponentView.mm`).
- Describe views to assistive technologies only through GTK's accessibility API
  (`ViewAccessibility`). A component's GTK widget describes itself
  (`accessibilityElement`), and a feature's screen gets an `accessibility` scenario.

Scripts: the CLI's code (`cli/`, `react-native.config.js`) is plain CommonJS. Node runs the
TypeScript scripts by stripping types, so use no enums, namespaces or parameter properties. They
import the CLI's modules with `import`, never `createRequire`, so the type-check checks what they
use.

## Finishing a change

1. Build the host (`pnpm build:host`), and run `pnpm typecheck`.
2. Give each feature a screen in `apps/tests/screens`, or extend one, with scenarios for its input in `apps/tests/scenarios`: real input (steps). Lay screens out at fixed positions, with the coordinates in
   the screen's comment. A scenario lists the errors it causes in `expectedErrors`.
3. Run `pnpm test:host`. Look at every new or changed reference before committing it: a
   reference that shows a bug makes the bug the expected result. Regenerate references
   (`--update`, which writes those that are new or differ) only for intended changes.
4. Format the code: `pnpm format`, oxfmt for the JavaScript and TypeScript, clang-format for the C++,
   rustfmt for the Rust.
5. Update the docs in the same change, and the Status page (`getting-started/status.md`) when a
   gap closes or opens. The docs' screenshots are the tests' references, from screens of their
   own (`Reference*`). The pages for apps also ship, as Markdown, in
   `@react-native-gtk/gtk` (`scripts/docs.mts` lists them), where apps' agents read them: write
   them for an app, not this repository. `pnpm test:cli` checks their links.

To upgrade React Native, follow `contributing/index.md`.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install dependencies and sync the platform package (`pnpm sync`) |
| `pnpm sync` | Write react-native's patched modules and types, and check the overrides against the installed react-native |
| `pnpm typecheck` | Type-check the apps and the scripts, and lint the Rust with Clippy |
| `pnpm format` | Format the JavaScript and TypeScript (oxfmt), the C++ (clang-format) and the Rust (rustfmt); `pnpm format:check` checks them |
| `pnpm build:host` | Configure the repository's build the first time, then build the host and the apps (`cmake --build build/host -- -k 0` shows every failure) |
| `pnpm test:host [SCENARIO…]` | Run the screenshot tests on the automation tool's headless compositor; `--update` regenerates references; failures leave screenshots, diffs and logs in `apps/tests/build/results/` |
| `pnpm test:cli` | Test what the CLI makes of an app's files, its configuration and its Flatpak manifest, and what `create-react-native-gtk` asks, in a real terminal |
| `pnpm test:new-app` | Create an app from the packed packages, build its Flatpak, run it and drive it, which needs Flatpak and a display. Fill the prebuilt host first, or it compiles the host; it fills the prebuilt automation tool if it's empty |
| `pnpm test:automation` | Test the automation tool (`cargo test`), then `drive-gtk` on the tests app; `UPDATE_PROTOCOL=1` in `packages/automation` rewrites `protocol.ts` from the Rust |
| `pnpm test:reference` | Test the API reference's extractor, and that the documented packages' exports have doc comments, and its links and screenshots reach something; `apps/website/scripts/reference/pages.mts` places the exports |
| `pnpm test:icons` | Test the Babel plugin that keeps only the icons an app uses |
| `pnpm test:styles` | Check the styles generated from libadwaita's stylesheet, in the targeted GNOME SDK, are current; `packages/gtk/scripts/generate-theme.mts` (the host's theme) and `packages/widgets/scripts/generate-style.mts` (the widgets package's typography and icon size) rewrite them |
| `pnpm test:jest` | Test the packages' mocks, which apps' Jest tests run on, the router's testing library, and the app template's tests |
| `pnpm test:router` | Test how the router makes routes of files and matches hrefs; how it navigates is the `router-conformance` scenario |
| `pnpm start` | Start Metro for the tests app (`pnpm --filter host-tests exec react-native start --no-interactive` without a terminal) |
| `pnpm bundle:gtk` | Bundle the tests app into `apps/tests/build/` |
| `./build/host/tests/bin/host-tests --app=<Screen>` | Run a screen of the tests app from Metro (`--bundle=<file>` for a bundle) |
| `pnpm docs:dev` / `pnpm docs:build` | Preview the website, or build it |
| `pnpm release <version>` | Open a release's pull request, which sets the packages' version; merged, the Release workflow publishes it (`contributing/index.md`) |
| `pnpm drive start -- ./build/host/tests/bin/host-tests --app=<Screen>`, then `pnpm drive screenshot \| tree \| click <x> <y> \| type <text> \| key <keys> \| resize <width> <height> \| logs \| stop` | Run an app on a headless desktop and drive it with real input, a command at a time, while Fast Refresh applies edits. Use it to check a change in the running app (`contributing/testing.md`); `pnpm test:automation` tests it |
