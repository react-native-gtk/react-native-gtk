# Native extensions

Status: accepted, not implemented yet.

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

Today `GtkMountingManager` has one hard-coded map per component (`textInputs_`, `images_`,
`switches_`, `activityIndicators_`). They become one interface, the GTK counterpart of iOS's
`RCTComponentViewProtocol` and Android's `ViewManager`:

```cpp
class ComponentView {
 public:
  virtual ~ComponentView() = default;
  // Props, state, layout and event emitter, as each mount updates them.
  virtual void update(const facebook::react::ShadowView& shadowView) = 0;
  virtual void runCommand(const std::string& name, const folly::dynamic& args) {}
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
(Switch, TextInput, Adwaita's widgets), or drawing (Image). The `RngtkView` functions in
`ViewWidget.h` become public API.

The platform's own components (TextInput, Image, Switch, ActivityIndicator, ScrollView)
move to this API as a built-in package, so the API is exercised by code we test, and the
mounting manager keeps no per-component code.

### Application hooks

```cpp
struct ApplicationConfig {
  // The GtkApplication subclass the host instantiates, such as
  // ADW_TYPE_APPLICATION. One package at most may set it.
  GType applicationType = GTK_TYPE_APPLICATION;
  // Creates the window the surface goes in, such as an AdwApplicationWindow.
  // One package at most may set it.
  std::function<GtkWindow*(GtkApplication*)> createWindow;
  // Runs when the application starts up, before any window.
  std::vector<std::function<void(GtkApplication*)>> onStartup;
};
```

Two packages setting the same exclusive hook is a startup error that names both, rather than
one silently winning. React Native's root view fills the window's content. An Adwaita app's
header bar and toolbars are components rendered by React Native (`<ToolbarView>`,
`<HeaderBar>`), as in GTK, where they are part of the window's content.

## Linking

Each app gets a native project, `gtk/`, as it has `android/` and `ios/`, created from the
template:

```
gtk/
  CMakeLists.txt    the app's executable: rngtk::host, plus the linked packages
  main.cpp          a few lines: runs the host with the linked packages
```

`react-native.config.js` stops returning null:

- `projectConfig` finds `gtk/` and reads the application ID from `app.json`.
- `dependencyConfig` returns a dependency's `gtk/` directory, CMake target and package class.

A CLI command, run by `run-gtk` and by the app's CMake configure step, writes:

- `linked-packages.cmake`: `add_subdirectory` and `target_link_libraries` for each package;
- `LinkedPackages.cpp`: `std::vector<std::unique_ptr<rngtk::Package>> linkedPackages()`;
- each package's codegen output, from its `codegenConfig`.

`rngtk-host`, the fixed executable we have today, remains for the playground and the tests,
built from the same library with the built-in package only.

## Building and distributing

Phase 1: every app compiles the host and React Native's C++ core from source, as `rngtk-host`
does today, with a compiler cache. It works now, but a first build takes about 35 minutes of
CPU time.

Phase 2: the core and the host are prebuilt, and apps compile only their own packages.
Prebuilt binaries need a stable ABI to build against, which the GNOME and Freedesktop Flatpak
runtimes give: an app built against a runtime runs on every distribution. Apps ship as
Flatpaks (see Decisions), so phase 2 builds against those runtimes. The extension API does not
depend on the phase.

## Plan

Each step leaves the tests passing.

1. Introduce `ComponentView` and `ComponentRegistry`, and move the built-in components to them.
2. Introduce `Package` and `ApplicationConfig`; build the host as a library, and `rngtk-host`
   from it with the built-in package.
3. Add the app template's `gtk/` project, `projectConfig`, `dependencyConfig` and the linking
   command, with codegen for packages. Prove it with a small package in this repository.
4. Create `react-native-adwaita`: `AdwApplication`, `AdwApplicationWindow`, the color scheme
   and accent color through `Appearance`, then Adwaita's components, a few at a time.

## Decisions

- **Repository.** `react-native-adwaita` lives in this monorepo, in
  `packages/react-native-adwaita`, while the extension API changes; one change updates both,
  and the tests cover both.
- **Names.** The packages keep the `@melix99` scope: `@melix99/react-native-gtk` and
  `@melix99/react-native-adwaita`. An organization scope can come before a public release.
- **Flatpak first.** Apps ship as Flatpaks, built against the GNOME and Freedesktop runtimes,
  so phase 2 prebuilds the core and the host against them.
