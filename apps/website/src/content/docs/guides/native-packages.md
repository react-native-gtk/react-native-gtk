---
title: Native packages
description: Link native packages into an app, write one, and give an app native code of its own.
---

A native package adds native code to apps: components, modules, and changes to the
application, as the [Adwaita package](/guides/adwaita/) does. Apps link the packages they depend
on, as React Native's autolinking does on Android, when they're built.

## The app's build

An app has no native project of its own, as `android/` and `ios/` are to the other platforms. The
platform builds it, with its CMake project for apps, from what the app's `app.json` says about it
([App configuration](/reference/app-json/)) and the native packages among its dependencies. A new
version of the platform brings a new version of its build, with no file of the app's to change.
To give the app native code, write a package ([below](#native-code-of-the-apps-own)).

`npx react-native init-gtk` sets up for GTK a React Native app that wasn't created for it: it gives
the app an application ID, which it needs, and a metainfo to start from
([What the desktop shows](/reference/app-json/#what-the-desktop-shows)), and writes React Native
GTK's section of its `AGENTS.md`, for AI agents ([Quick start](/getting-started/quick-start/#commands)).

### TypeScript

The gtk package has its own types for `react-native`: React Native's, with what gtk adds, such as
`gtk` among [`Platform`](/guides/styling/#per-platform)'s platforms. As Metro bundles the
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

### Building it with CMake

`npm run gtk` builds the app in Flatpak's SDK. To package the app for a distribution, build it with
the platform's project for apps, `host/app` in `@react-native-gtk/gtk`, with Clang, as the host,
and the system's libraries, naming the app's directory:

```sh
cmake -S node_modules/@react-native-gtk/gtk/host/app -B build/gtk -G Ninja \
  -DRNGTK_APP_DIR=$PWD -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build build/gtk
./build/gtk/bin/MyApp        # a development build loads the app from Metro
```

A development build, the default (`-DCMAKE_BUILD_TYPE=Debug`), loads the app from
Metro; others, such as `-DCMAKE_BUILD_TYPE=Release`, bundle its JavaScript and assets into
`share/MyApp`, next to `bin/`, compile the bundle to Hermes bytecode, as Android and iOS do, with
a `hermesc` built from the same source as the app's Hermes, and run that (`-DRNGTK_BUNDLE`
overrides it).

`cmake --install build/gtk` installs the executable, the bundle and the host's shared
libraries in the prefix the build is configured with (`-DCMAKE_INSTALL_PREFIX`), and, with an
application ID, what the desktop knows the app by, as GNOME's apps install it: its launcher, which
starts it through D-Bus activation and declares what it opens, its icon, and its metainfo, if it
has one of its own ([What the desktop shows](/reference/app-json/#what-the-desktop-shows)). The launcher
and the D-Bus service name the installed executable, so configure the build with the prefix it
installs to.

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

When the build is configured, `npx react-native generate-gtk` writes what differs between apps:
a CMake file that builds each native package among the app's dependencies, with its codegen
output, `linkedApp()`, the app as `app.json` describes it with its packages, which the
platform's `main.cpp` runs, and the launcher and D-Bus service. It runs again when
`package.json`, `app.json`, or a file they name changes.

## Native code of the app's own

An app's own native code is a package in the app's folder, such as `packages/my-package`, which
the app depends on as on any other, with a `file:` dependency, and links as it links the others:

```sh
npm install ./packages/my-package
```

Its `rngtk::Package` gives the app its components and modules, and changes the application
through its hooks, such as `applicationCreated`, which hands it the `GtkApplication` before the
app runs. React Native GTK's benchmarks app, in its repository, has one,
`apps/benchmarks/benchmark-package`, which records the frames the app paints from GTK's
signals. The Flatpak builds it with the app
([Flatpak](/guides/flatpak/#the-manifest)).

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

Any GTK library makes a package this way:

| Library | Components | Modules |
| --- | --- | --- |
| GStreamer, as [`@react-native-gtk/video`](/guides/video/) does | `VideoView`: a `GtkPicture` showing a player's paintable | Players, apart from their views, with their state |
| GtkSourceView | A code editor: a `GtkSourceView` in a `GtkScrolledWindow`, whose text changes are events, as `TextInput`'s | Its languages and themes |
| Widget libraries, such as WebKitGTK, VTE and libshumate | Their widgets, as components without children | Their libraries, as [Flatpak modules](#libraries-the-runtime-lacks) where the runtime lacks them |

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
names it, in `accessibilityText`. See [accessibility](/contributing/architecture/accessibility/).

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
[layout](/contributing/architecture/native-extensions/#layout).

It gets each change as iOS's component views do: `updateProps`, `updateState` and
`updateLayoutMetrics` with the old values, then `finalizeUpdates`. `propsAs<MyButtonProps>()`
and `eventEmitterAs<MyButtonEventEmitter>()` give the current props and the events to send.
A container overrides `mountChild` to put its React children in its own slots, and
`handleCommand` runs the commands JavaScript dispatches to it, handing those it doesn't know to
`ComponentView::handleCommand`, which takes the `focus` and `blur` commands that `ref.focus()` and
`ref.blur()` send every view. Everything runs on the main thread.
