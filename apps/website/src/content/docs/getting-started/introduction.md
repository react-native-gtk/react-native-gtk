---
title: Introduction
description: What React Native GTK is, and how it fits with React Native.
sidebar:
  order: 1
---

React Native GTK makes it easy to build native Linux apps with React Native. Knowing React is enough
to start, and the result is a real GTK app, not a webview: its widgets, input and accessibility are
GTK's own, and it follows the desktop's settings.

A new app gets one setup, which most apps never need to replace: the
[Adwaita package](/guides/adwaita/) for libadwaita's components, its
[native navigation](/guides/navigation/), [file-based routing](/guides/routing/) with Expo Router's
conventions, and [Flatpak](/guides/flatpak/) to build and ship. The apps look like GNOME apps, and run
on other Linux desktops too. To start one, see the [quick start](/getting-started/quick-start/).

Underneath is the platform, `@react-native-gtk/gtk`, an
[out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms) like React Native
for Windows: an app adds it next to `react-native`, and builds for Linux with
`--platform gtk`; in code, `Platform.OS` is `'gtk'`. It is not a fork: React Native's JavaScript comes
from npm, and its C++ core (Fabric, Yoga, TurboModules and Hermes) from the matching release. An app
that already runs on Android and iOS can [add Linux](/guides/native-packages/) the same way.

These docs cover what is specific to GTK. For React Native itself, its components and APIs,
see [reactnative.dev](https://reactnative.dev/docs/getting-started); the
[components and APIs](/reference/components/) reference lists what works on GTK so far, and
the [roadmap](/getting-started/roadmap/) what comes next.

The project is in early development, targeting React Native 0.88.
