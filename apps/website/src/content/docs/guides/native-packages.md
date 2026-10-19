---
title: Native packages
description: Give an app its gtk/ project, link native packages into it, and write one.
---

A native package adds native code to apps: modules, and changes to the application, as the
[Adwaita package](/guides/adwaita/) does. Apps link the packages they depend on, as React
Native's autolinking does on Android, into their own native project, `gtk/`.

## The app's native project

`gtk/` is to GTK what `android/` and `ios/` are to the other platforms: a CMake project whose
executable runs the app with the host and its native packages. Add it from the template:

```sh
npx react-native init-gtk
```

It holds a `CMakeLists.txt` and a `main.cpp`, which are the app's to change. Build it with
Clang, as the host:

```sh
cmake -S gtk -B build/gtk -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build build/gtk
./build/gtk/bin/MyApp        # a development build loads the app from Metro
```

The executable runs the app `app.json` names, in a window with its `displayName`, and the
desktop knows it by its application ID, a reverse domain name that GTK apps have:

```json
{
  "name": "MyApp",
  "displayName": "My App",
  "gtk": {"applicationId": "org.example.MyApp"}
}
```

With an application ID, launching the app again shows the running app's window rather than a
second one. A development build, the default (`-DCMAKE_BUILD_TYPE=Debug`), loads the app from
Metro; others, such as `-DCMAKE_BUILD_TYPE=Release`, bundle its JavaScript and assets into
`share/MyApp`, next to `bin/`, and run the bundle (`-DRNGTK_BUNDLE` overrides it). `cmake --install build/gtk --prefix <prefix>` installs
the executable, the bundle and the host's shared libraries. The command line can still ask
for another source: `--bundle=<file>`, `--dev-server=<host>:<port>`, or another app name.

Its build compiles the host and React Native's C++ from source, which takes a while the first
time, and needs React Native's sources at the release the platform targets: give a checkout
of that tag with `-DREACT_NATIVE_DIR=<path>`. A prebuilt host is planned.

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
  (`<rngtk/Package.h>`): its native modules, and the hooks it sets on the application.
- A `codegenConfig` in `package.json` is generated as on Android, before the package's
  project is configured, into a library called `react_codegen_<name>` to link: a module's
  spec becomes a C++ spec, `Native<Module>CxxSpec`, in `<name>/<name>JSI.h`, which the
  module implements.

The tests' package, in `apps/tests/test-package`, is a small example: a module with a spec in
TypeScript, implemented in C++.

Native components in packages are planned; packages provide modules and application hooks
today.
