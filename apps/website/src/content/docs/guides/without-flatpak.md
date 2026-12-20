---
title: Without Flatpak
description: Build, run and ship an app with the system's libraries, as distributions' packages do.
---

Apps build and ship as [Flatpaks](/guides/flatpak/), which need nothing of your system but
Flatpak. Build with the system's libraries instead only when the app ships another way, such as a
distribution's package. Choose it in `app.json`:

```json
{
  "gtk": {
    "applicationId": "org.example.MyApp",
    "flatpak": false
  }
}
```

The commands stay the same:

```sh
npm run gtk                     # develop: builds with the system's libraries, and runs with Metro
npm run gtk -- --mode release   # see it as people will: builds the release, and runs it
npm run build                   # ship it: installs the release in build/system/install
```

[`drive-gtk`](/guides/driving/) runs the development build on the system too.

## What the system needs

The libraries the GNOME runtime has, as new:

- GTK 4.24 or later, and libadwaita 1.10 or later
- libsoup 3, glycin 2, Pango, HarfBuzz, ICU and the Wayland client library
- For the packages the app has: libportal for `@react-native-gtk/notifications`, SQLite 3.37 for
  `@react-native-gtk/sqlite`, and GStreamer 1.28 with GstPlay for `@react-native-gtk/video`
- Clang, CMake, Ninja and pkg-config
- The libraries the app's [native packages](/guides/native-packages/) use, which a Flatpak would
  build as its modules

Install their development packages with your distribution's. A library that's missing, or too old,
stops the build, which names it.

The first build compiles the host and React Native's C++, which takes several minutes, as the
prebuilt host is built for the GNOME runtime. Later builds compile only what changed.

## While developing

`npm run gtk` builds the development build in `build/system/debug`, and runs it with Metro, with
none of a Flatpak's sandbox: it can use what you can, with no permissions to ask for. What it
stores goes in your own directories, such as `~/.local/share`.

## Shipping it

`npm run build` builds the release in `build/system/release`, and installs it in
`build/system/install`, as a package would in `/usr`: the executable, the bundled JavaScript, the
host's shared libraries, in a directory of the app's own (`lib64/<name>`, or `lib/<name>`), so that
apps installed side by side each have theirs, and what the desktop knows the app by, its launcher,
icon and metainfo.

A distribution's package builds the app with the platform's CMake project for apps, the same build,
with its own prefix and flags:

```sh
cmake -S node_modules/@react-native-gtk/gtk/host/app -B build/gtk -G Ninja \
  -DRNGTK_APP_DIR=$PWD -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/usr \
  -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build build/gtk
DESTDIR=<package root> cmake --install build/gtk
```

It needs the app's `node_modules`, as it bundles the JavaScript with Metro. It downloads the
sources of React Native's C++ dependencies as it configures. For a build without the network, put
them in a directory first, as
`node_modules/@react-native-gtk/gtk/host/cmake/third-party-archives.json` lists them
(`<name>.tar.gz`), and name it with `-DRNGTK_DOWNLOADS_DIR`.
