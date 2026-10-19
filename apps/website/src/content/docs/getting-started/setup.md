---
title: Set up
description: Build the native host and run the playground app.
sidebar:
  order: 2
---

## Requirements

- Node 22.18 or newer, and pnpm, which `corepack enable` provides at the version the
  project pins.
- To build the host: Clang (React Native's C++ does not build with GCC), CMake 3.25 or newer,
  Ninja, GTK 4.24 or newer (GNOME 51, Fedora 45), libadwaita 1.10 for the Adwaita package,
  libsoup 3, glycin 2, OpenSSL, and Python 3 for Hermes.

On Fedora:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libadwaita-devel libsoup3-devel \
  glycin-devel glycin-gtk4-devel openssl-devel libatomic libicu-devel readline-devel python3
```

## Build

```sh
git submodule update --init --depth 1   # React Native's C++ sources
pnpm install                            # also generates the platform's JavaScript

pnpm build:host                         # configures build/host the first time, then builds
```

The first configure downloads React Native's third-party C++ libraries and Hermes (about
200 MB), and the first build compiles all of them, which takes a while. Later builds are
incremental. `pnpm build:host` is CMake underneath: to configure differently, for example
with `-DCMAKE_CXX_COMPILER_LAUNCHER=ccache` to speed up rebuilds from scratch, run
`cmake -S packages/react-native-gtk/host -B build/host -G Ninja` yourself first.

Next, [run an app](/getting-started/running/).
