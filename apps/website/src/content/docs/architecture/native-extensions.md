---
title: Native extensions
description: How packages add native components, modules and application changes, from libadwaita to GStreamer.
sidebar:
  order: 3
---

How packages other than the platform add native code to a React Native GTK app: components,
native modules and changes to the application itself. The first such package is
`@react-native-gtk/adwaita`, for GNOME apps built with libadwaita; later ones are third-party
native modules and the Expo-like tooling.

## Adwaita

Adwaita support is a package on top of the GTK platform, as Expo UI is on top of React Native
for iOS and Android. The `gtk` platform renders React Native's core components;
`@react-native-gtk/adwaita` adds Adwaita's components and turns the app into an Adwaita app:
`AdwApplication` (which loads libadwaita's stylesheet, so the core components' GTK widgets look
Adwaita too), an `AdwApplicationWindow`, and the style manager's color scheme and accent color.
What it needs from the platform, a way to add components and modules and to change how the
application and window are made, is what every native package needs, so it proves the
extension API. Apps that do not want the GNOME look never load libadwaita.

## What a native package contains

```
packages/adwaita/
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

The host is a library, `rngtk::host`, with public headers under `rngtk/`. A package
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

  // What describes the view to assistive technologies, as iOS's
  // accessibilityElement: the view, or a GTK widget the component shows, such
  // as a GtkSwitch, which describes its own role and state.
  virtual GtkAccessible* accessibilityElement() const;
  // The view's role without a role prop, and its content as text, which
  // names it and the accessible views around it, as a paragraph's text does.
  virtual GtkAccessibleRole accessibleRole() const;
  virtual std::string accessibilityText() const;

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
  void add(std::function<std::shared_ptr<ComponentView>(RngtkView* view)> createView);
};
```

Every component instance keeps an `RngtkView`, drawn with GSK like any view, so layout,
backgrounds, borders, transforms, hit testing and pointer events work for all components.
A component view adds its content to it: a native GTK widget through `setViewNativeChild`
(Switch, TextInput, Adwaita's widgets), or its own drawing in `snapshotContent` (Image,
Text, TextInput's placeholder), which the view draws in CSS's order with its background,
shadows and border. A component that shows its content over everything, as Modal does, shows
a layer over the view's surface (`showSurfaceLayer`), which then alone takes input and the
keyboard focus. `ComponentView`, `ComponentRegistry` and what component views do with the
view widget (`<rngtk/View.h>`: the native child, its layout, surface layers, the view's tag,
its component view and whether GTK sizes its width) and the components GTK sizes
(`<rngtk/SizedByGtk.h>`) are public API; the rest of the view widget stays the host's.

The host describes every view to assistive technologies from its accessibility props, as
[accessibility](/architecture/accessibility/) describes; a component view gives it the
component's role, text and the GTK widget that describes it.

The platform's own components (Text, TextInput, Image, Switch, ActivityIndicator,
ScrollView) use this API, so it is exercised by code we test, and the mounting manager keeps
no per-component code. ScrollView, whose content goes in a GtkViewport, uses `mountChild`.

### Layout

React Native lays everything out with Yoga, on its JavaScript thread, where GTK cannot be
used. So:

- **Leaf widgets** (a video, a code editor, a map, a terminal) fill the frame Yoga gives them.
  A component that sizes itself from its content, like a video from its natural size, has a
  custom shadow node (codegen's `interfaceOnly`) whose `measureContent` reads a size from its
  state; the component view, on the main thread, sets that state when it learns the size, and
  React Native lays out again: measurement never touches GTK. A component that measures as
  its GTK widget, as Switch does as its `GtkSwitch`, gets that size from its view
  (`setViewNativeChildMeasured`), which GTK measures where it is, with the style it has there,
  as libadwaita gives a switch in a header bar margins, and anew whenever its style or what it
  shows changes; until then, its state holds the size a widget has out of any window. The size
  comes as GTK allocates the view, so the component view updates its state as React Native's
  do by default, which lays it out again after the frame.
- **Containers that size their children themselves** (AdwToolbarView, GtkPaned,
  AdwNavigationView, GtkStack) put each child view in a slot with `mountChild`, telling their
  children apart by their component views (`componentViewOf`), as iOS's component views do by
  their classes. A child GTK sizes, as the toolbar view sizes its content, is a component of its
  own (`<rngtk/SizedByGtk.h>`): GTK allocates its view, which asks for its native child's
  size, or none without one, as a surface's root does; its component view (`SizedByGtk`)
  reports each size into its shadow node's state (`SizedByGtkShadowNode`), at once, on the
  main thread (`EventQueue::UpdateMode::unstable_Immediate`, as iOS's scroll view reports its
  content offset), so the commit mounts before the view places its children, in the same
  frame; the shadow node takes that size, whatever its style says. Until GTK has allocated it,
  Yoga lays it out as its style says, so the first frame comes close. A GTK widget whose size
  depends on where it is, as a header bar's does, is a child GTK sizes too: libadwaita makes a
  header bar 46 pixels high in a toolbar view, 40 with another top bar, and taller for what it
  shows, so GTK measures it in place, and resizes it whenever its style or what it shows
  changes, as it does any widget. Any other child measures as its frame, and GTK gives it that
  size, except in the dimensions the container sizes, in which it asks for its native child's
  size: a toolbar view's bars take its width (`setViewWidthSizedByGtk`), which their layout
  stretches them to as well. Its size request then only changes with its layout. A layout
  that mounts while GTK allocates, as a size GTK gives a view commits at once, with any state
  updates waiting, asks GTK to measure the views it resizes once GTK has allocated, in the same
  frame, as nothing may ask for a size while GTK allocates. A container whose
  children's changes apply as one, as a navigation view's are pushes and pops, also derives
  from `MountingTransactionObserving`, as on iOS: it learns of each transaction before its
  mutations, when it can still save what the transaction deletes, and after them, when it
  applies the change. iOS libraries that wrap native
  navigation, such as react-native-screens, use the same state round trip. A container keeps
  its children views of their own (`ChildrenFormStackingContext`), which React Native would
  otherwise flatten into it when they only lay out theirs.

### Threads

GTK is used on the main thread only. Component views run there. Native module methods run on
the JavaScript thread, and libraries such as GStreamer call back on threads of their own; both
use `runOnMainThread` before touching GTK, and event emitters, which may be called from any
thread, to reach JavaScript. Work that blocks, such as network or file access, goes elsewhere,
as the image loader's does.

### Public API

What packages build on, under `rngtk/` and versioned with the platform:

- `Package`, `ComponentView`, `ComponentRegistry` and `ApplicationConfig`;
- what component views do with the view widget (`View.h`): its tag, the native child with its
  layout, layers over its surface, its component view, and whether GTK sizes its width;
- the shadow node, state and component view part of a component GTK sizes (`SizedByGtk.h`);
- React Native's own C++ API: shadow nodes, props, event emitters, state, TurboModules.

Anything else in the host is private, and becomes public as packages need it, such as
`runOnMainThread`, and `setWidgetStyle` to color stock widgets. A package built for one version of the platform
rebuilds for the next; the API changes with React Native's own C++ API, which is not stable
either.

### Application hooks

```cpp
struct ApplicationConfig {
  // The GtkApplication subclass the host instantiates, such as
  // ADW_TYPE_APPLICATION. One package at most may set it.
  GType applicationType = GTK_TYPE_APPLICATION;
  // Sets the app's color scheme, as Appearance.setColorScheme asks, such as
  // through AdwStyleManager, which sets GTK's setting itself. One package at
  // most may set it; without it, the host sets GTK's setting.
  std::function<void(GtkInterfaceColorScheme)> setColorScheme;
  // Creates the window, with the surface and what shows over it as its
  // content, such as an AdwApplicationWindow. One package at most may set
  // it; without it, the host creates a GtkApplicationWindow.
  std::function<GtkWindow*(GtkApplication*, GtkWidget* content)> createWindow;
};
```

Hooks are added as packages need them. Those planned: `onStartup`, which runs before any
window, for `gst_init` say; `onWindowCreated`, with each window; and `onShutdown`, after React
Native has stopped.

Two packages setting the same exclusive hook is a startup error that names both. React
Native's root view fills the window's content. An Adwaita app's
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
  `codegenConfig`.

`react-native autolink-gtk`, which the app's CMake project runs when it is configured, writes
into the build directory:

- `autolinking.cmake`: the host, unless the build has it, and each package's codegen library
  and `add_subdirectory`, with `RNGTK_LINKED_LIBRARIES` for the app's executable;
- `LinkedApp.cpp`: `rngtk::App linkedApp()`, the app as `app.json` describes it, with its
  packages, which the template's `main.cpp` runs with `runHost`;
- each package's codegen output, from its `codegenConfig`, generated as on Android, with
  only the C++ built (`rngtk_add_codegen_library`).

`rngtk-host` runs the playground and most tests, built from the same library with no
packages, and `rngtk-adwaita-host` with the Adwaita package. The playground and the tests app
have `gtk/` projects too, which the host's own build includes; the tests app's links the
tests' package. A package finds the system libraries it uses in its own `gtk/CMakeLists.txt`,
with `pkg_check_modules`, as the host finds GTK.

The [roadmap](/getting-started/roadmap/) describes what comes next for packages: more
application hooks, Flatpak and a prebuilt host.
