---
title: Native packages
description: Add Linux to an existing app, link native packages, and write one in C++.
---

A native package adds native code to apps: components, modules, and changes to the application,
as the [Adwaita package](/guides/adwaita/) does. Apps link the packages they depend on when they're
built, as React Native's autolinking does on Android.

## The app's build

An app has no native project of its own, as `android/` and `ios/` are on other platforms. The
platform builds it from its [`app.json`](/reference/app-json/) and the native packages among its
dependencies. A new version of the platform brings a new build, with no file of yours to change.

To add Linux to an app you already have, add `@react-native-gtk/gtk` next to `react-native`, and
run `npx react-native init-gtk`. It gives the app an application ID and a metainfo to start from,
and writes React Native GTK's section of its `AGENTS.md` ([Quick start](/getting-started/quick-start/#for-ai-agents)).

### TypeScript

The gtk package has its own types for `react-native`, with what gtk adds, such as `Platform.OS`'s
`'gtk'`. An app's `tsconfig.json` takes them by extending its config after React Native's, as a new
app's does:

```json
{
  "extends": ["@react-native/typescript-config", "@react-native-gtk/gtk/typescript-config"]
}
```

An app with `paths` of its own adds
`"react-native": ["./node_modules/@react-native-gtk/gtk/types_generated/index.d.ts"]` to them.

### Without Flatpak

`npm run gtk` builds the app in Flatpak's SDK. To package it for a distribution, build it with
the platform's CMake project for apps, with Clang and the system's libraries:

```sh
cmake -S node_modules/@react-native-gtk/gtk/host/app -B build/gtk -G Ninja \
  -DRNGTK_APP_DIR=$PWD -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build build/gtk
cmake --install build/gtk
```

A release build bundles the JavaScript as Hermes bytecode, and installs the app with its launcher,
icon and metainfo. A development build, the default, loads the app from Metro. Without the prebuilt
host, the first build compiles the host and React Native's C++, which takes a while.

## Native code of the app's own

An app's own native code is a package in the app's folder, such as `packages/my-package`, which the
app depends on as on any other, and links as it links the others:

```sh
npm install ./packages/my-package
```

The Flatpak builds it with the app.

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
  (`<rngtk/Package.h>`): its components, its modules, and the hooks it sets on the application,
  such as `applicationCreated`.
- A `codegenConfig` in `package.json` generates C++ from the specs, as on Android, into a library
  called `react_codegen_<name>` to link.

The tests' package, in the repository's `apps/tests/test-package`, is a small example.

Any GTK library makes a package this way:

| Library | Components | Modules |
| --- | --- | --- |
| GStreamer, as [`@react-native-gtk/video`](/guides/video/) does | `VideoView`: a `GtkPicture` showing a player's paintable | Players, apart from their views, with their state |
| GtkSourceView | A code editor: a `GtkSourceView` in a `GtkScrolledWindow`, whose text changes are events, as `TextInput`'s | Its languages and themes |
| Widget libraries, such as WebKitGTK, VTE and libshumate | Their widgets, as components without children | Their libraries, as [Flatpak modules](#libraries-the-runtime-lacks) where the runtime lacks them |

### Libraries the runtime lacks

A package whose library isn't in the GNOME runtime builds it as a
[Flatpak module](https://docs.flatpak.org/en/latest/module-sources.html), and asks for the
permissions it uses:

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


Builds build these modules first, and again only when they change, into `/app`, where
`pkg_check_modules` finds them. A `git` source needs a `commit`, and any other source with a `url`
a `sha256`, so that a build is the same each time.

## Native modules

A module's spec, written with `TurboModuleRegistry` as on Android and iOS, becomes a C++ spec that
the module implements. The package gives the module from `getTurboModule`:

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

Its methods run on the JavaScript thread: touch GTK only on the main thread, with
`rngtk::runOnMainThread` (`<rngtk/MainThread.h>`).

## Native components

A component's spec is a `*NativeComponent.ts` file, as on Android and iOS:

```ts
export interface NativeProps extends ViewProps {
  label: string;
  onClicked?: CodegenTypes.DirectEventHandler<null>;
}

export default codegenNativeComponent<NativeProps>('MyButton') as HostComponent<NativeProps>;
```

The package registers its descriptor with an `rngtk::ComponentView`, which shows each instance, as
iOS's component views do:

```cpp
void registerComponents(rngtk::ComponentRegistry& registry) override {
  registry.add<MyButtonComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<MyButtonComponentView>(view);
  });
}
```

The host lays out and styles each instance's view as any React Native view. The component view
adds a GTK widget to it, with `rngtk::setViewNativeChild`, or draws in `snapshotContent`. It gets
each change as iOS's do: `updateProps`, `updateState` and `updateLayoutMetrics`, then
`finalizeUpdates`.

[Native extensions](/contributing/architecture/native-extensions/) has the rest: widgets that size
themselves, containers, accessibility, and the application's hooks.
