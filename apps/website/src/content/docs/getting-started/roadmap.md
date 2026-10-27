---
title: Roadmap
description: What is planned next, from components and the ecosystem's packages to prebuilt hosts and Flatpak.
sidebar:
  order: 4
---

What works today is listed in the [components and APIs](/reference/components/) reference.
This page collects what is planned.

## Components and APIs

- **Text to assistive technologies by character and word** (`GtkAccessibleText`), and links
  inside text (`GtkAccessibleHypertext`), as GTK's labels give them: today a `Text` is read
  whole, by its name.
- `Alert.prompt`'s text fields, and apps receiving URLs through `Linking`.
- Key events (`onKeyDown`, `onKeyUp`) and `ref.focus()` on views, once React Native releases
  them (see [keyboard focus](/architecture/focus/)).

## The ecosystem

The packages grow to serve each kind of app:

- **GTK's own components**, in `@react-native-gtk/gtk`, next to React Native's, as React Native
  for Windows ships Windows' own: menus and popovers, header bars, file dialogs. They work on
  any desktop, so GTK apps and GNOME apps both use them.
- **Desktop integration**, in a package of its own, such as `@react-native-gtk/portals`:
  freedesktop's portals for opening files, notifications and opening URIs, which every
  desktop implements, so cross-platform apps fit in on Linux too.
- **A CLI**, `@react-native-gtk/cli`, with a template for each kind of app: Linux added to an
  existing app, a new GTK app, and a new GNOME app.

## Adwaita

The [Adwaita package](/guides/adwaita/) gains Adwaita's components, a few at a time, after
the toolbar view and the header bar: buttons in the header bar, at its start and end, then a
navigation view, a clamp, preference rows and banners. Like the toolbar view, the navigation
view is a container whose children GTK sizes, through the
[layout](/architecture/native-extensions/#layout) the extension API describes.

The package lives in this repository while the extension API changes, so one change updates
both, and the tests cover both.

## Navigation

GNOME apps navigate with libadwaita's own widgets, driven by
[React Navigation](https://reactnavigation.org/), whose core is plain JavaScript: its
navigation state, linking and deep links, state persistence and typed routes all work
unchanged. The work splits as React Navigation's own `native-stack` does between
`react-native-screens`, which holds the native views, and the navigator:

- **The components, in the Adwaita package**, which apps can use without a router too:
  `NavigationView` and `NavigationPage` (`AdwNavigationView`), `ViewStack` (`AdwViewStack`,
  with `AdwViewSwitcher` and `AdwViewSwitcherBar`), and `NavigationSplitView`
  (`AdwNavigationSplitView`, and `AdwOverlaySplitView`).
- **The navigators, in a JavaScript package of their own**, such as
  `@react-native-gtk/adwaita-navigation`, built with React Navigation's
  `useNavigationBuilder` and `createNavigatorFactory`: a stack on the navigation view, tabs
  on the view stack, and a sidebar on the split view. A screen's `options.title` titles its
  page, and each page's toolbar view and header bar show the back button.

A navigation view pops pages itself, from its back button, a swipe, Escape, Alt+Left and the
mouse's back button. As `react-native-screens` does, the page reports each pop to JavaScript
(`onPopped`), and the navigator dispatches it to React Navigation's state without animating
it again; pushes and pops from JavaScript are reconciled with the view's stack. Deep links
arrive through `Linking`.

The order: the navigation view and its pages, with their pop events; the stack navigator;
then tabs and the split view. File-based routes, as Expo Router's, follow on top: Metro's
`require.context` maps an `app/` directory to React Navigation's static configuration. Expo
Router takes custom navigators (`withLayoutContext`), so these navigators fit its layouts
once Expo's modules run on GTK.

## Native packages

The [extension API](/architecture/native-extensions/) grows as packages need it: application
hooks to run at startup, with each window and at shutdown, and public helpers such as
`runOnMainThread`. These packages show how others map to
it:

| Package | Components | Modules and hooks |
| --- | --- | --- |
| GStreamer video | `<Video>`: a `GtkPicture` showing GStreamer's paintable sink; natural size through state; playback events from the bus | Controls as commands or a module; `gst_init` on startup; the window for fullscreen; audio and GPU permissions |
| GtkSourceView | `<CodeEditor>`: a `GtkSourceView` in a `GtkScrolledWindow`; text changes as events, as TextInput's | Languages and themes through a module |
| Any GTK widget library (WebKitGTK, VTE, libshumate) | Leaf widgets as native children | Flatpak modules for libraries the runtime lacks |

## Building and distributing

Today every app compiles the host and React Native's C++ core, from the `react-native` package
it installs, which takes about 35 minutes of CPU time the first time.

- **A `run-gtk` command**, which builds the app's native project and runs it, as `run-android`
  and `run-ios` do.
- **Flatpak.** Apps ship as Flatpaks, built against the GNOME and Freedesktop runtimes. A
  package finds the system libraries it uses in its own `gtk/CMakeLists.txt`; the runtime
  has GTK, libadwaita, GtkSourceView and GStreamer's base plugins, and a package declares the
  rest in its `react-native.config.js`: Flatpak modules to build, such as GStreamer's GTK 4
  video sink, and permissions (`finish-args`), such as audio or the GPU. The app's manifest is
  generated from those and its `app.json`.
- **A prebuilt host.** The core and the host are prebuilt against those runtimes, which give
  them a stable ABI, and apps compile only their own packages.
- **Publishing** the packages on npm, under the `@react-native-gtk` scope.
