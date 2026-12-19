---
title: How it works
description: How React Native GTK plugs into React Native, and renders with GTK.
sidebar:
  order: 1
---

## JavaScript

`@react-native-gtk/gtk` registers the `gtk` platform with React Native's CLI. On gtk, an app
runs the JavaScript of the `react-native` it has, with the package's own `.gtk.js` variants of
the modules that differ in their place, which the app's Metro config and Jest preset resolve:
upstream's Android or iOS variants reused as they are, files of gtk's own, or upstream's patched
with exact text replacements, so upgrades flag any change to a patched line.
[Contributing](/contributing/#javascript-variants) explains how to add one.

## The native host

The host builds on ReactCommon, React Native's C++ core, as Android and iOS do: its
`ReactHost` runs Hermes and Fabric, and it provides what is platform-specific:

- **Mounting.** Fabric commits a shadow tree and hands the host its changes. Each view becomes
  a GTK widget that draws its background, borders, shadows and images with GSK, GTK's
  renderer, at the frame Yoga computed. Some components embed GTK's own widgets: GtkText and
  GtkTextView for text inputs, GtkSwitch, AdwSpinner, and a GtkScrolledWindow for scroll
  views. The widgets package's components are GTK's and libadwaita's widgets.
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

[The native host](/contributing/architecture/host/) describes the host in detail, and
[native extensions](/contributing/architecture/native-extensions/) how packages add their own components
and modules.
