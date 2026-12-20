---
title: Build the repository
description: Build the native host, the automation tool and the repository's apps.
---

## Requirements

- Node 22.18 or newer, and pnpm, which `corepack enable` provides at the version the
  project pins.
- To build the host: Clang (React Native's C++ does not build with GCC), CMake 3.25 or newer,
  Ninja, GTK 4.24 or newer (GNOME 51, Fedora 45), libadwaita 1.10 for the widgets package,
  libsoup 3, glycin 2, libportal for the notifications package, SQLite 3.37 for the SQLite
  package, GStreamer 1.28 with GstPlay for the video package, Wayland's client library and
  wayland-scanner, and Python 3 for Hermes.
- To play videos, GStreamer's base and good plugins, and its GTK 4 sink.
- To build the automation tool, which the build includes: rustup, which installs the Rust the automation tool
  pins the first time it builds, a C linker (GCC's) and libxkbcommon.

On Fedora:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libadwaita-devel libsoup3-devel \
  glycin-devel glycin-gtk4-devel libportal-gtk4-devel wayland-devel libatomic libicu-devel \
  gstreamer1-devel gstreamer1-plugins-bad-free-devel \
  gstreamer1-plugins-base gstreamer1-plugins-good gstreamer1-plugin-gtk4 \
  readline-devel python3 rustup gcc libxkbcommon-devel
rustup-init -y --profile minimal --default-toolchain none
```

## Build

```sh
pnpm install                            # also generates the platform's JavaScript

pnpm build:host                         # configures build/host the first time, then builds
```

The first configure downloads React Native's third-party C++ libraries and Hermes (about
200 MB), and the first build compiles all of them, which takes a while. Later builds are
incremental. `pnpm build:host` is CMake underneath: to configure differently, for example
with `-DCMAKE_CXX_COMPILER_LAUNCHER=ccache` to speed up rebuilds from scratch, run
`cmake -S packages/gtk/host -B build/host -G Ninja` yourself first.

Next, [run an app](/contributing/running/).
