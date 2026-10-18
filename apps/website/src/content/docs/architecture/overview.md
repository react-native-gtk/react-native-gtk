---
title: How it works
description: How React Native GTK plugs into React Native, and renders with GTK.
sidebar:
  order: 1
---

## JavaScript

React Native's CLI lets a platform package stand in for `react-native` when bundling for it.
`@melix99/react-native-gtk` registers the `gtk` platform, so Metro resolves every
`react-native` import to it. The package is a copy of react-native's JavaScript, made when it
is installed, plus `.gtk.js` variants of the modules that differ: upstream's Android or iOS
variants reused as they are, or patched with exact text replacements, so upgrades flag any
change to a patched line.

## The native host

The host builds on `ReactCxxPlatform`, React Native's generic C++ platform: `ReactHost` runs
Hermes and Fabric, and the host provides what is platform-specific:

- **Mounting.** Fabric commits a shadow tree and hands the host its changes. Each view becomes
  a GTK widget that draws its background, borders, shadows and images with GSK, GTK's
  renderer, at the frame Yoga computed. Some components embed GTK's own widgets: GtkText and
  GtkTextView for text inputs, GtkSwitch, GtkSpinner, and a GtkScrolledWindow for scroll
  views.
- **Text.** Text is measured and drawn with the same Pango layout, so measurement and drawing
  cannot disagree.
- **Images.** The image manager loads with the host's loader, which fetches over HTTP and
  decodes with glycin, in a sandbox.
- **Input.** Presses become React Native's touch events, and pointer motion its pointer
  events, from which React Native derives hover.
- **Networking.** `fetch`, WebSockets and Metro's connection use libsoup, on a thread of its
  own.

React Native runs JavaScript on its own thread; the host touches GTK on the main thread only,
and delivers events to JavaScript before each main loop iteration waits, so an idle app does
not wake up.

## The host's sources

The host's C++ is grouped as iOS groups its own, in `packages/react-native-gtk/host`:

| Path | Contents |
| --- | --- |
| `src/main.cpp` | The application: starts React Native and the window, and stops them |
| `src/AppWindow.cpp` | The window, which reports its size, scale and focus |
| `src/ReactHostFactory.cpp` | Creates and configures React Native's host |
| `src/mounting` | The mounting manager, the view widget and its drawing, the component registry |
| `src/components` | The component views of the built-in components |
| `src/modules` | The native modules the host provides, such as `DeviceInfo` and `AppState` |
| `src/images`, `src/network`, `src/input` | The image loader, the network clients, touch and pointer input |
| `platform` | GTK versions of React Native's platform-specific C++, such as text layout |

[Native extensions](/architecture/native-extensions/) describes how packages will add their
own components and modules.
