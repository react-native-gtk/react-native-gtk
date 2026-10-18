---
title: Set up
description: Build the native host and run the playground app.
sidebar:
  order: 2
---

## Requirements

- Node 22.13 or newer, and pnpm, which `corepack enable` provides at the version the
  project pins.
- To build the host: Clang (React Native's C++ does not build with GCC), CMake 3.25 or newer,
  Ninja, GTK 4.14 or newer, libsoup 3, glycin 2, OpenSSL, and Python 3 for Hermes.

On Fedora:

```sh
sudo dnf install clang cmake ninja-build gtk4-devel libsoup3-devel glycin-devel \
  glycin-gtk4-devel openssl-devel libatomic libicu-devel readline-devel python3
```

## Build

```sh
git submodule update --init --depth 1   # React Native's C++ sources
pnpm install                            # also generates the platform's JavaScript

CC=clang CXX=clang++ cmake -S packages/react-native-gtk/host -B build/host -G Ninja
cmake --build build/host
```

The first configure downloads React Native's third-party C++ libraries and Hermes (about
200 MB), and the first build compiles all of them, which takes a while. Later builds are
incremental; with `ccache`, configure with `-DCMAKE_CXX_COMPILER_LAUNCHER=ccache` to speed up
rebuilds from scratch.

Next, [run an app](/getting-started/running/).
