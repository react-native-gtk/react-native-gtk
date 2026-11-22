---
title: Roadmap
description: The milestones that take React Native GTK to its first release, and what follows.
sidebar:
  order: 5
---

What works today is listed in the [components and APIs](/reference/components/) reference. This
page collects what comes next, as outcomes, in order.

## A first app in minutes

Creating and running an app should take one command and very little waiting.

- **Publishing** the packages and the prebuilt host for x86_64, so that apps compile only their own
  code, then for ARM.
- **Performance numbers**, for long lists, memory and startup, measured and published.

## Apps that feel at home

What a real GNOME app needs.

- **Adwaita's components** that apps need: a clamp, the rest of its
  [boxed list](/guides/adwaita/#boxed-lists) rows, banners and toasts.
- **Navigation transition events**, `transitionStart` and `transitionEnd`.
- **Key events** (`onKeyDown`, `onKeyUp`) and `ref.focus()` on views, once React Native releases
  them (see [keyboard focus](/architecture/focus/)).

## Packages for the platform

Each feature is a package of its own, with a JavaScript API like Expo's where that makes sense.

- **Clipboard:** copying and pasting text and images on the display's clipboard, with
  expo-clipboard's API.
- **[Portals](/guides/portals/):** running in the background, then the rest of freedesktop's
  portals.
- **Secure storage**, through the system's secret service.
- **Apps receiving URLs** through `Linking`.
- **Native libraries:** [the extension API](/architecture/native-extensions/) grows as packages need
  it. These packages show how others map to it:

| Package | Components | Modules and hooks |
| --- | --- | --- |
| [Video](/guides/video/), done | `<VideoView>`: a `GtkPicture` showing a player's paintable, sized as GTK measures it | Players apart from their views, on GStreamer's GstPlay, as a native module, with their state from the bus; `gst_init` as the app is created; the sound server's permission; the screen kept on while one plays with its sound. Next: fullscreen, audio and subtitle tracks, and the desktop's media controls (MPRIS) |
| GtkSourceView | `<CodeEditor>`: a `GtkSourceView` in a `GtkScrolledWindow`; text changes as events, as TextInput's | Languages and themes through a module |
| Any GTK widget library (WebKitGTK, VTE, libshumate) | Leaf widgets as native children | Their libraries, as Flatpak modules where the runtime lacks them |

## Shipping apps

- **Flatpak** is [how apps are developed and ship](/guides/flatpak/), and a package
  [declares the modules and permissions it needs](/guides/native-packages/#libraries-the-runtime-lacks).
  Next: a manifest ready to submit to Flathub.
- **Native distro packages** work too, for anyone with the required GTK and libadwaita.
- **Tests of user flows,** written as Maestro flows, run with real input on a headless desktop, beside
  the [Jest tests](/guides/testing-apps/) apps have.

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
