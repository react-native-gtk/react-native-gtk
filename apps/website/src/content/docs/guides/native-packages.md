---
title: Native packages
description: Give an app its gtk/ project, link native packages into it, and write one.
---

A native package adds native code to apps: components, modules, and changes to the
application, as the [Adwaita package](/guides/adwaita/) does. Apps link the packages they depend on, as React
Native's autolinking does on Android, into their own native project, `gtk/`.

## The app's native project

`gtk/` is to GTK what `android/` and `ios/` are to the other platforms: a CMake project whose
executable runs the app with the host and its native packages. Add it from the template:

```sh
npx react-native init-gtk
```

It also writes React Native GTK's section of the app's `AGENTS.md`, for AI agents
([Quick start](/getting-started/quick-start/#commands)).

### TypeScript

The gtk package has its own types for `react-native`: React Native's, with what gtk adds, such as
`gtk` among [`Platform`](/reference/components/#platform)'s platforms. As Metro bundles the
package for `react-native` on gtk, TypeScript takes its types for `react-native` with
`@react-native-gtk/gtk/typescript-config`, which an app's `tsconfig.json` extends after React
Native's own config, as a new app's does:

```json
{
  "extends": ["@react-native/typescript-config", "@react-native-gtk/gtk/typescript-config"]
}
```

It maps `react-native` with `paths`, which an app's own `paths` would replace: an app with
`paths` of its own adds `"react-native": ["./node_modules/@react-native-gtk/gtk/types_generated/index.d.ts"]`
to them.

The project holds a `CMakeLists.txt` and a `main.cpp`, which are the app's to change. Its `CMakeLists.txt`
is short, as `rngtk_add_app` makes the app of it, so what that does comes with new versions of the
platform. Add to the target it makes as to any other. `npm run gtk` builds it in Flatpak's SDK. To
package the app for a distribution, build it with Clang, as the host, and its libraries:

```sh
cmake -S gtk -B build/gtk -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build build/gtk
./build/gtk/bin/MyApp        # a development build loads the app from Metro
```

The executable runs the app `app.json` names, from the file `package.json`'s `main` names, or
`index.js` without one, in a window with its `displayName`, and the desktop knows it by its
application ID, a reverse domain name that GTK apps have:

```json
{
  "name": "MyApp",
  "displayName": "My App",
  "version": "1.0.0",
  "gtk": {
    "applicationId": "org.example.MyApp",
    "window": {"width": 800, "height": 600, "minimumWidth": 360, "minimumHeight": 294}
  }
}
```

`gtk.mimeTypes` and `gtk.schemes` are what the app opens, which its launcher declares, so the
desktop offers it for those files and opens those links with it: `"mimeTypes": ["text/markdown"]`,
`"schemes": ["myapp"]` for `myapp://` URLs. The app gets them through
[`Linking`](/reference/components/#linking). `gtk.newWindow` is the component GNOME Shell's
"New Window" opens a window of: one the app registers, or `true` for its main component
([`AppWindow`](/reference/components/#appwindow)). Without it, the launcher declares a single
main window.

With an application ID, launching the app again shows the running app's active window rather
than a second one, and the app is named in the desktop and to assistive technologies by its
`displayName`. The window opens at `width` by `height`, 800 by 600 without them, and the user can
resize it down to `minimumWidth` by `minimumHeight`, in logical pixels, its title bar included.
Unlike GTK's widgets, React Native's layout gives the window no minimum size, so give the
least size the app's screens fit in: GNOME's apps fit 360 by 294, and an Adwaita app's
window is at least 360 by 200 without one. A development build, the default (`-DCMAKE_BUILD_TYPE=Debug`), loads the app from
Metro; others, such as `-DCMAKE_BUILD_TYPE=Release`, bundle its JavaScript and assets into
`share/MyApp`, next to `bin/`, compile the bundle to Hermes bytecode, as Android and iOS do, with
a `hermesc` built from the same source as the app's Hermes, and run that (`-DRNGTK_BUNDLE`
overrides it).

`cmake --install build/gtk` installs the executable, the bundle and the host's shared
libraries in the prefix the build is configured with (`-DCMAKE_INSTALL_PREFIX`), and, with an
application ID, what the desktop knows the app by, as GNOME's apps install it: its launcher,
`gtk/app.desktop.in`, which starts it through D-Bus activation (`gtk/app.service.in`) and
declares what it opens, and its
icon, `gtk/icons/hicolor/scalable/apps/<application ID>.svg`, if it has one. The launcher
and the D-Bus service name the installed executable, so configure the build with the prefix
it installs to. `app.desktop.in` is the app's to change, as its categories. So is `gtk/app.metainfo.xml.in`,
which software stores such as GNOME Software and Flathub list the app by: its `summary` needs
writing, and the app's `version` from `app.json`, which `--version` prints too, is its release.

The app is a `GtkApplication`, which parses the command line, with GApplication's own options,
such as D-Bus activation's, and opens the files and URLs it's given, as `Linking` gives them. A
release build takes no other options, as Android's and iOS's apps take none: it runs its own
bundle, without Metro or the debugger. A development build can also run another bundle
(`--bundle=<file>`) or app (`--app=<name>`), or load from Metro elsewhere
(`--dev-server=<host>:<port>`).

In Flatpak's SDK, where `npm run gtk` builds it, its build uses the prebuilt host,
`@react-native-gtk/host-linux-x64` (`-DRNGTK_PREBUILT_DIR`), so it compiles only the app's own code
and its packages'. It needs the same version of React Native as the host was built with.
Without it, as when a distribution packages the app with CMake and its own libraries, it compiles the host and React Native's C++ from the app's `react-native` package,
which takes a while the first time.

When the project is configured, `npx react-native autolink-gtk` finds the native packages
among the app's dependencies, and writes what links them: a CMake file that builds each
one, with its codegen output, and `linkedApp()`, the app as `app.json` describes it with its
packages, which `main.cpp` passes to the host.
It runs again when `package.json` or `app.json` changes.

## Writing a package

A package has a `gtk/` directory with a CMake project, and says what apps link in its
`react-native.config.js`:

```js
module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'mypackage',
        packageHeader: 'my-package/MyPackage.h',
        packageFactory: 'mypackage::createMyPackage',
      },
    },
  },
};
```

- `gtk/CMakeLists.txt` defines `cmakeTarget`, a library that links `rngtk::host`.
- `packageFactory`, declared in `packageHeader`, returns the package's `rngtk::Package`
  (`<rngtk/Package.h>`): its native components and modules, and the hooks it sets on the
  application.
- A `codegenConfig` in `package.json` is generated as on Android, before the package's
  project is configured, into a library called `react_codegen_<name>` to link: a module's
  spec becomes a C++ spec, `Native<Module>CxxSpec`, in `<name>/<name>JSI.h`, which the
  module implements, and a component's spec its props, event emitter, shadow node and
  component descriptor, in `react/renderer/components/<name>/`.

The tests' package, in `apps/tests/test-package`, is a small example: a module and a
component, with specs in TypeScript, implemented in C++.

### Libraries the runtime lacks

A package whose library isn't in the GNOME runtime builds it as a [Flatpak
module](https://docs.flatpak.org/en/latest/module-sources.html), and asks for the permissions it
uses, in the same place:

```js
gtk: {
  // ...
  flatpak: {
    modules: [
      {
        name: 'library',
        buildsystem: 'cmake-ninja',
        'config-opts': ['-DCMAKE_BUILD_TYPE=Release'],
        cleanup: ['/include', '/lib/pkgconfig', '*.a'],
        sources: [
          {type: 'git', url: 'https://example.org/library.git', commit: '<commit>'},
        ],
      },
    ],
    finishArgs: ['--socket=pulseaudio'],
  },
},
```

Both `npm run gtk` and release builds build these modules first, and again only when they change.
They install into `/app`, where `pkg_check_modules` finds them from the package's
`gtk/CMakeLists.txt`.

A build must be the same each time, so a `git` source needs a `commit`, and any other source with a
`url` a `sha256` or `sha512`. Local files are found from the package. Packages may share a module if
they define it the same way, and it builds once.

## Native modules

A module's spec, written with `TurboModuleRegistry` as on Android and iOS, becomes a C++ spec
that the module implements. The package gives the module for each React instance from
`getTurboModule`, as Android's packages do from `getModule`:

```cpp
std::shared_ptr<facebook::react::TurboModule> getTurboModule(
    const std::string& name,
    const rngtk::ReactContext& context) override {
  if (name == MyModule::kModuleName) {
    return std::make_shared<MyModule>(context.jsInvoker());
  }
  return nullptr;
}
```

The instance asks once for each module, and keeps it. Its `ReactContext`
(`<rngtk/ReactContext.h>`), as Android's `ReactApplicationContext`, gives the module its
JavaScript (`jsInvoker`), what the host shares with it (`contextContainer`), and the
instance's other modules (`getTurboModule`). A module that keeps the context holds it weakly
(`weak_from_this`), as the instance holds its modules. The module's methods run on the
JavaScript thread.

## Native components

A component's spec is a `*NativeComponent.ts` file, as on Android and iOS, which declares its
props and events:

```ts
export interface NativeProps extends ViewProps {
  label: string;
  onClicked?: CodegenTypes.DirectEventHandler<null>;
}

export default codegenNativeComponent<NativeProps>('MyButton') as HostComponent<NativeProps>;
```

Codegen turns it into a component descriptor, `MyButtonComponentDescriptor`. The package
registers it with the view that shows each instance, an `rngtk::ComponentView`
(`<rngtk/ComponentView.h>`), the counterpart of iOS's component views and Android's view
managers:

```cpp
void registerComponents(rngtk::ComponentRegistry& registry) override {
  registry.add<MyButtonComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<MyButtonComponentView>(view);
  });
}
```

Every instance has a view, which the host lays out and styles as any React Native view:
background, borders, transforms, touches and pointer events work as they do for `View`. The
component view adds its content to it:

- a GTK widget, with `rngtk::setViewNativeChild` (`<rngtk/View.h>`), which fills the view
  inside its padding and border;
- or its own drawing, in `snapshotContent`.

Assistive technologies read the view as its accessibility props describe it. A GTK widget
that describes itself, as a button or an entry does, is returned from `accessibilityElement`:
it then takes the view's label and the keyboard focus, and keeps its own role and state. A
component that draws its content gives its role in `accessibleRole`, and its text, which
names it, in `accessibilityText`. See [accessibility](/architecture/accessibility/).

Hold GLib and GObject references as GTK's own code does: a local with `g_autoptr` and
`g_autofree`, handed on with `g_steal_pointer`, and a member released in the component view's
destructor with `g_clear_object` or `g_clear_pointer`. A reference a container holds, such as
the pages of a vector, is a `rngtk::GObjectRef<T>`, or a `rngtk::GRef<T, Free>` for any other
type (`<rngtk/GRef.h>`), released with the element.

A component that shows its content over the whole app, as `Modal` does, shows a GTK widget
over the view's surface instead, with `rngtk::showSurfaceLayer`: only the topmost layer takes
touches, the pointer and the keyboard focus, until `rngtk::hideSurfaceLayer`.

A container widget, such as a `GtkPaned`, puts its React children in its own slots, in
`mountChild`. Its JavaScript wraps each part of what it holds in a `Slot`
(`@react-native-gtk/gtk/slot`), with a name, which `rngtk::slotName` (`<rngtk/Slot.h>`) gives
the container, and the container aligns it, as GTK's containers align their children: GTK sizes
a slot along each axis the container fills it on, and what it holds sizes it along the others.
A component whose GTK widget sizes itself, as a switch, has a `rngtk::SizedByGtkLeafShadowNode`
(`<rngtk/SizedByGtk.h>`), or a `rngtk::SizedByGtkShadowNode` when it holds React children GTK
places, and its component view keeps a `rngtk::SizedByGtk`, which gives the shadow node what
GTK says of its size; every other view is sized by React Native's layout: see
[layout](/architecture/native-extensions/#layout).

It gets each change as iOS's component views do: `updateProps`, `updateState` and
`updateLayoutMetrics` with the old values, then `finalizeUpdates`. `propsAs<MyButtonProps>()`
and `eventEmitterAs<MyButtonEventEmitter>()` give the current props and the events to send.
A container overrides `mountChild` to put its React children in its own slots, and
`handleCommand` runs the commands JavaScript dispatches to it, handing those it doesn't know to
`ComponentView::handleCommand`, which takes the `focus` and `blur` commands that `ref.focus()` and
`ref.blur()` send every view. Everything runs on the main thread.
