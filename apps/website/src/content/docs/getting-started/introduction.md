---
title: Introduction
description: What React Native GTK is, and how it fits with React Native.
sidebar:
  order: 1
---

React Native GTK lets React Native apps run on Linux. It renders them with GTK 4, the
toolkit of GNOME and many other Linux applications, so they look and behave like native
apps. It serves three kinds of apps:

- **Cross-platform apps**, which add Linux next to Android and iOS.
- **GTK apps**, Linux apps that fit any desktop.
- **GNOME apps**, which follow GNOME's design with libadwaita.

Every app uses the platform, `@react-native-gtk/gtk`, an
[out-of-tree platform](https://reactnative.dev/docs/out-of-tree-platforms) like React Native
for Windows: an app adds it next to `react-native`, and builds for Linux with
`--platform gtk`; in code, `Platform.OS` is `'gtk'`. A GNOME app also adds the
[Adwaita package](/guides/adwaita/), `@react-native-gtk/adwaita`. It is not a fork: React
Native's JavaScript comes from npm, and its C++ core (Fabric, Yoga, TurboModules and Hermes)
from the matching release.

These docs cover what is specific to GTK. For React Native itself, its components and APIs,
see [reactnative.dev](https://reactnative.dev/docs/getting-started); the
[components and APIs](/reference/components/) reference lists what works on GTK so far, and
the [roadmap](/getting-started/roadmap/) what comes next.

The project is in early development, targeting React Native 0.88.
