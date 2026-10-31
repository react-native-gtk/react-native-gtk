---
title: Roadmap
description: The milestones that take React Native GTK to its first release, and what follows.
sidebar:
  order: 4
---

What works today is listed in the [components and APIs](/reference/components/) reference. This
page collects what comes next, as outcomes, in order.

## A first app in minutes

Creating and running an app should take one command and very little waiting.

- **A CLI** that creates a project with libadwaita, navigation and file-based routing, runs it, and
  checks the system with `doctor`.
- **A prebuilt host.** Today every app compiles the host and React Native's C++ core, which takes
  about 35 minutes of CPU time the first time. Apps should compile only their own code.
- **Performance numbers**, for long lists, memory and startup, measured and published.

## Apps that feel at home

What a real GNOME app needs.

- **File-based routing**, following Expo Router's conventions: an `app/` directory, `_layout`,
  `Link` and `useRouter`, on [the Adwaita navigators](/guides/navigation/).
- **`PlatformColor`** for the theme's colors, which custom views need to follow the accent color
  and dark mode. `Button` follows the accent color with it.
- **Icons:** GNOME's icons, imported like any icon library's, such as `<EditFindIcon size={16} />`.
- **Selectable text**, and text read by character and word to assistive technologies, with links
  inside it (`GtkAccessibleText`, `GtkAccessibleHypertext`).
- **Adwaita's components** that apps need: a clamp, preference rows and banners, toasts, and its
  dialogs for `Alert` and `Modal`.
- **Navigation transition events**, `transitionStart` and `transitionEnd`.
- **Key events** (`onKeyDown`, `onKeyUp`) and `ref.focus()` on views, once React Native releases
  them (see [keyboard focus](/architecture/focus/)).

## Packages for the platform

Each feature is a package of its own, with a JavaScript API like Expo's where that makes sense.

- **Portals:** opening files, notifications, opening URIs and running in the background, then the
  rest of freedesktop's portals.
- **Secure storage**, through the system's secret service.
- **Apps receiving URLs** through `Linking`.
- **Native libraries:** [the extension API](/architecture/native-extensions/) grows as packages need
  it, with a hook that hands a package the `GtkApplication*` for GTK's own `startup`,
  `window-added` and `shutdown` signals. These packages show how others map to it:

| Package | Components | Modules and hooks |
| --- | --- | --- |
| GStreamer video | `<Video>`: a `GtkPicture` showing GStreamer's paintable sink; natural size through state; playback events from the bus | Controls as commands or a module; `gst_init` on startup; the window for fullscreen; audio and GPU permissions |
| GtkSourceView | `<CodeEditor>`: a `GtkSourceView` in a `GtkScrolledWindow`; text changes as events, as TextInput's | Languages and themes through a module |
| Any GTK widget library (WebKitGTK, VTE, libshumate) | Leaf widgets as native children | Flatpak modules for libraries the runtime lacks |

## Shipping apps

- **Flatpak**, the recommended way to ship, against the GNOME runtime. A package declares what it
  needs in its `react-native.config.js`: Flatpak modules to build, such as GStreamer's GTK 4 video
  sink, and permissions (`finish-args`), such as audio or the GPU. The app's manifest is generated
  from those and its `app.json`, with its JavaScript and C++ sources for an offline build.
- **Native distro packages** work too, for anyone with the required GTK and libadwaita.

## Docs for everyone

- **A start guide and tutorial**, for people new to GTK, React or both.
- **React Native for GTK developers:** what it is, what runs where, and why it isn't a webview.
- **Component reference** with screenshots, and **copyable screens** for common layouts.
- **Docs for agents:** each page as Markdown, an `llms.txt` index, the docs in the npm packages at
  their version, and an `AGENTS.md` in new projects.

## The first release

Published on npm under the `@react-native-gtk` scope, as `0.88.0-beta.1`.

## After it

- **Compatibility:** React Native's RNTester running on GTK, as a public report of what works.
- **More of React Native,** by what apps ask for, such as right-to-left layout and `LayoutAnimation`.
- **What companies need,** from talking to them with something to show.
- **ARM.**
