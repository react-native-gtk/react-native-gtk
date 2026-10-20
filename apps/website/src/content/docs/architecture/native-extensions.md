---
title: Native extensions
description: How packages add native components, modules and application changes, from libadwaita to GStreamer.
sidebar:
  order: 2
---

Status: accepted. Step 1 of the plan is done: `ComponentView` and `ComponentRegistry` exist in
the host, and the built-in components use them.

How packages other than the platform add native code to a React Native GTK app: components,
native modules and changes to the application itself. The first such package is
`react-native-adwaita`, for GNOME apps built with libadwaita; later ones are third-party native
modules and the Expo-like tooling.

## Adwaita: a package, not a second backend

Two shapes were considered for Adwaita support.

**A separate backend**, a second platform (say `Platform.OS === 'adwaita'`) with its own host.
It would let the host use `AdwApplication` and Adwaita's styling unconditionally. But:

- Its JavaScript package would be a second full copy of react-native's JavaScript, with its own
  `.adwaita.js` variants, nearly all identical to the `.gtk.js` ones.
- Libraries check `Platform.OS`. Every library supporting GTK would have to learn a second
  name, and an app could not move between plain GTK and Adwaita without changing code.
- Most of the host would be shared anyway: an Adwaita app is a GTK app. The difference is the
  application and window it creates, its stylesheet, and the extra widgets it offers.

**A package on top of the GTK platform**, as Expo UI is on top of React Native for iOS and
Android. One platform, `gtk`, renders React Native's core components; `react-native-adwaita`
adds Adwaita's components and turns the app into an Adwaita app: `AdwApplication` (which loads
libadwaita's stylesheet, so the core components' GTK widgets look Adwaita too), an
`AdwApplicationWindow`, and the style manager's color scheme and accent color.

**Decision: a package.** What it needs from the platform, a way to add components and modules
and to change how the application and window are made, is what every native package needs, so
building it proves the extension API. Apps that do not want the GNOME look never load
libadwaita.

## What a native package contains

```
react-native-adwaita/
  package.json              codegenConfig: the specs of its components and modules
  react-native.config.js    dependency.platforms.gtk: how to build and register it
  src/                      JavaScript: specs (codegenNativeComponent, TurboModule) and wrappers
  gtk/
    CMakeLists.txt          a library target, linking rngtk::host
    AdwaitaPackage.cpp      the package: registers everything below
    ...                     component views and modules, in C++
```

The JavaScript side is the same as for iOS and Android: specs written with
`codegenNativeComponent` and `TurboModuleRegistry`, which React Native's codegen turns into C++
props, event emitters, shadow nodes, component descriptors and module specs. Android already
uses that C++ output; the GTK platform uses it too.

## The extension API

The host becomes a library, `rngtk::host`, with public headers under `rngtk/`. A package
implements one interface:

```cpp
namespace rngtk {

class Package {
 public:
  virtual ~Package() = default;

  // Component descriptors for the shadow tree, and the views that show the
  // components in GTK.
  virtual void registerComponents(ComponentRegistry& registry) {}

  // Native modules, consulted before the platform's own.
  virtual std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& name,
      const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker) {
    return nullptr;
  }

  // Changes to the application: see "Application hooks".
  virtual void configureApplication(ApplicationConfig& config) {}
};

} // namespace rngtk
```

### Component views

Each component shows its instances with one interface, the GTK counterpart of iOS's
`RCTComponentViewProtocol` and Android's `ViewManager`. A mount passes it what changed, as
iOS's mounting manager does: every part when the view is inserted, and only the changed ones
when it is updated, each with its old value, then `finalizeUpdates` once. The base class keeps
the props, event emitter and layout metrics, as iOS's `RCTViewComponentView` does, so a
component keeps only what is its own, such as the state it follows:

```cpp
class ComponentView {
 public:
  virtual ~ComponentView() = default;
  virtual void runCommand(const std::string& name, const folly::dynamic& args);

  // Where the component's React children go, as iOS's
  // mountChildComponentView and Android's ViewGroupManager decide. By default
  // they go in the component's RngtkView, at the frames React Native
  // computed. A container widget overrides them to put children in its own
  // slots: a GtkPaned's panes, an AdwNavigationView's pages.
  virtual void mountChild(RngtkView* child, int index);
  virtual void unmountChild(RngtkView* child, int index);

 protected:
  // Each runs when a mount changes that part, with the mount's old value.
  virtual void updateProps(const Props::Shared& props, const Props::Shared& oldProps) {}
  virtual void updateState(const State::Shared& state, const State::Shared& oldState) {}
  virtual void updateLayoutMetrics(
      const LayoutMetrics& layoutMetrics, const LayoutMetrics& oldLayoutMetrics) {}
  // After them, with the parts that changed.
  virtual void finalizeUpdates(UpdateMask updateMask) {}

  // Draws the component's content, as iOS's drawRect: above the view's
  // background, below its children and border.
  virtual void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox) {}

  Props::Shared props_;
  EventEmitter::Shared eventEmitter_;
  LayoutMetrics layoutMetrics_;
};

struct ComponentRegistry {
  // Adds a component: its descriptor, and the view each instance gets.
  template <typename Descriptor>
  void add(std::function<std::unique_ptr<ComponentView>(RngtkView* view)> createView);
};
```

Every component instance keeps an `RngtkView`, drawn with GSK like any view, so layout,
backgrounds, borders, transforms, hit testing and pointer events work for all components.
A component view adds its content to it: a native GTK widget through `setViewNativeChild`
(Switch, TextInput, Adwaita's widgets), or its own drawing in `snapshotContent` (Image,
Text, TextInput's placeholder), which the view draws in CSS's order with its background,
shadows and border. `ComponentView`, `ComponentRegistry` and what component views do with
the view widget (`<rngtk/View.h>`: the native child, its layout, the view's tag) are public
API; the rest of the view widget stays the host's.

The platform's own components (TextInput, Image, Switch, ActivityIndicator, ScrollView)
move to this API as a built-in package, so the API is exercised by code we test, and the
mounting manager keeps no per-component code. ScrollView, whose content goes in a
GtkViewport, is the first to use `mountChild`.

### Layout

React Native lays everything out with Yoga, on its JavaScript thread, where GTK cannot be
used. So:

- **Leaf widgets** (a video, a code editor, a map, a terminal) fill the frame Yoga gives them.
  A component that sizes itself from its content, like a video from its natural size, has a
  custom shadow node (codegen's `interfaceOnly`) whose `measureContent` reads a size from its
  state; the component view, on the main thread, sets that state when it learns the size, and
  React Native lays out again. Switch measures to a size computed on the main thread, the
  simpler case of the same rule: measurement never touches GTK.
- **Containers that size their children themselves** (GtkPaned, AdwToolbarView,
  AdwNavigationView, GtkStack) put each child view in a slot with `mountChild`. The child is
  then laid out by GTK, not by its parent's Yoga node: the component view reports each slot's
  size into its shadow node's state, and the custom shadow node lays out each child as a root
  of that size. iOS libraries that wrap native navigation, such as react-native-screens, use
  the same state round trip.

### Threads

GTK is used on the main thread only. Component views run there. Native module methods run on
the JavaScript thread, and libraries such as GStreamer call back on threads of their own; both
use `runOnMainThread` before touching GTK, and event emitters, which may be called from any
thread, to reach JavaScript. Work that blocks, such as network or file access, goes elsewhere,
as the image loader's does.

### Public API

What packages build on, under `rngtk/` and versioned with the platform:

- `Package`, `ComponentView`, `ComponentRegistry` and `ApplicationConfig`;
- the `RngtkView` functions: native child and insets, frame, style, image, cursor;
- `runOnMainThread`, and `setWidgetStyle` to color stock widgets;
- React Native's own C++ API: shadow nodes, props, event emitters, state, TurboModules.

Anything else in the host is private. A package built for one version of the platform
rebuilds for the next; the API changes with React Native's own C++ API, which is not stable
either.

### Application hooks

```cpp
struct ApplicationConfig {
  // The GtkApplication subclass the host instantiates, such as
  // ADW_TYPE_APPLICATION. One package at most may set it.
  GType applicationType = GTK_TYPE_APPLICATION;
  // Creates the window the surface goes in, such as an AdwApplicationWindow.
  // One package at most may set it.
  std::function<GtkWindow*(GtkApplication*)> createWindow;
  // Runs when the application starts up, before any window: gst_init, say.
  std::vector<std::function<void(GtkApplication*)>> onStartup;
  // Runs with each window the host creates.
  std::vector<std::function<void(GtkWindow*)>> onWindowCreated;
  // Runs when the application shuts down, after React Native has stopped.
  std::vector<std::function<void(GtkApplication*)>> onShutdown;
  // Sets the app's color scheme, as Appearance.setColorScheme asks, such as
  // through AdwStyleManager, which sets GTK's setting itself. One package at
  // most may set it; without it, the host sets GTK's setting.
  std::function<void(GtkInterfaceColorScheme)> setColorScheme;
};
```

Two packages setting the same exclusive hook is a startup error that names both, rather than
one silently winning. React Native's root view fills the window's content. An Adwaita app's
header bar and toolbars are components rendered by React Native (`<ToolbarView>`,
`<HeaderBar>`), as in GTK, where they are part of the window's content.

## Linking

Each app gets a native project, `gtk/`, as it has `android/` and `ios/`, created from the
template by `react-native init-gtk`:

```
gtk/
  CMakeLists.txt    the app's executable: rngtk::host, plus the linked packages
  main.cpp          a few lines: runs the host with the linked packages
```

The platform's `react-native.config.js` (`cli/`):

- `projectConfig` finds `gtk/`, and reads the app's name, display name and application ID
  from `app.json`.
- `dependencyConfig` returns a dependency's `gtk/` directory, CMake target, and the header
  and factory function of its package, from the dependency's `react-native.config.js`, and its
  `codegenConfig`. It will return what the dependency adds to the app's Flatpak manifest
  (see below).

`react-native autolink-gtk`, which the app's CMake project runs when it is configured, and
`run-gtk` will, writes into the build directory:

- `autolinking.cmake`: the host, unless the build has it, and each package's codegen library
  and `add_subdirectory`, with `RNGTK_LINKED_LIBRARIES` for the app's executable;
- `LinkedApp.cpp`: `rngtk::App linkedApp()`, the app as `app.json` describes it, with its
  packages, which the template's `main.cpp` runs with `runHost`;
- each package's codegen output, from its `codegenConfig`, generated as on Android, with
  only the C++ built (`rngtk_add_codegen_library`).

`rngtk-host`, the fixed executable we have today, remains for the playground and most tests,
built from the same library with no packages, and `rngtk-adwaita-host` with the Adwaita
package. The playground and the tests app have `gtk/` projects too, which the host's own build
includes; the tests app's links the tests' package.

### System libraries and Flatpak

A package finds the system libraries it uses in its own `gtk/CMakeLists.txt`, with
`pkg_check_modules`, as the host finds GTK. Shipped as a Flatpak, an app gets what its
runtime has (GTK, libadwaita, GtkSourceView and GStreamer's base plugins are in the GNOME
runtime), and a package declares the rest in its `react-native.config.js`:

- Flatpak modules to build, such as GStreamer's GTK 4 video sink from gst-plugins-rs;
- permissions (`finish-args`), such as audio for video playback or the GPU.

The app's manifest is generated from those and its own `app.json`.

## Building and distributing

Phase 1: every app compiles the host and React Native's C++ core from source, as `rngtk-host`
does today, with a compiler cache. It works now, but a first build takes about 35 minutes of
CPU time.

Phase 2: the core and the host are prebuilt, and apps compile only their own packages.
Prebuilt binaries need a stable ABI to build against, which the GNOME and Freedesktop Flatpak
runtimes give: an app built against a runtime runs on every distribution. Apps ship as
Flatpaks (see Decisions), so phase 2 builds against those runtimes. The extension API does not
depend on the phase.

## Examples

How packages people will want map to the API:

| Package | Components | Modules and hooks |
| --- | --- | --- |
| Adwaita | Header bar, toolbar view, navigation view, clamp, preference rows, banners: native children, containers with `mountChild` | `AdwApplication` and `AdwApplicationWindow` through `ApplicationConfig`; color scheme and accent color through `Appearance` |
| GStreamer video | `<Video>`: a `GtkPicture` showing GStreamer's paintable sink; natural size through state; playback events from the bus | Controls as commands or a module; `gst_init` on startup; the window for fullscreen; audio and GPU permissions |
| GtkSourceView | `<CodeEditor>`: a `GtkSourceView` in a `GtkScrolledWindow`; text changes as events, as TextInput's | Languages and themes through a module |
| Any GTK widget library (WebKitGTK, VTE, libshumate) | Leaf widgets as native children | Flatpak modules for libraries the runtime lacks |

## Plan

Each step leaves the tests passing.

1. Introduce `ComponentView` and `ComponentRegistry`, with `mountChild`, and move the
   built-in components to them, ScrollView included. *Done.*
2. Introduce `Package` and `ApplicationConfig`; build the host as a library, and `rngtk-host`
   from it with the built-in package. *Done, with the hooks packages use so far: native
   components and modules, the application type and the color scheme. `Package` gains the
   others as packages first use them.*
3. Add the app template's `gtk/` project, `projectConfig`, `dependencyConfig` and the linking
   command, with codegen for packages. Prove it with a small package in this repository.
   *Done: `init-gtk`, `autolink-gtk`, and the tests' package in `apps/tests/test-package`, a
   module and a component, a `GtkButton`, which the tests app links. Apps know their name, title and application ID from
   `app.json`, and release builds bundle their JavaScript and install. The Flatpak manifest
   comes later. Until
   the host is prebuilt (phase 2), an app's build needs React Native's sources, which the
   `react-native` npm package does not fully include.*
4. Create `react-native-adwaita`: `AdwApplication`, `AdwApplicationWindow`, the color scheme
   and accent color through `Appearance`, then Adwaita's components, a few at a time. Its
   first container, AdwToolbarView, proves the layout of GTK-sized children. *Begun, before
   step 3, with `rngtk-adwaita-host` linking it: `AdwApplication`, whose stylesheet carries
   the accent color, and the color scheme. `AdwApplicationWindow` comes with the header bar
   component, as it has no title bar of its own.*

## Decisions

- **Repository.** `react-native-adwaita` lives in this monorepo, in
  `packages/react-native-adwaita`, while the extension API changes; one change updates both,
  and the tests cover both.
- **Names.** The packages keep the `@melix99` scope: `@melix99/react-native-gtk` and
  `@melix99/react-native-adwaita`. An organization scope can come before a public release.
- **Flatpak first.** Apps ship as Flatpaks, built against the GNOME and Freedesktop runtimes,
  so phase 2 prebuilds the core and the host against them.
