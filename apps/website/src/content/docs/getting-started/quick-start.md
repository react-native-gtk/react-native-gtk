---
title: Quick start
description: Create a native Linux app and run it, in a few commands.
sidebar:
  order: 2
---

```sh
npm create react-native-gtk MyApp
cd MyApp
npm run gtk
```

That creates an app with libadwaita and its navigation, builds it, and opens it with
[Metro](https://metrobundler.dev/), so what you change in `app/` shows at once, as each file there is a
[route](/guides/routing/). It builds and runs in
Flatpak's GNOME SDK, whatever your distribution ships. The first run downloads the SDK, once, and
then compiles only your app's own code, as the host is prebuilt.

## What you need

Node.js and [Flatpak](https://flatpak.org/setup/). `npm run gtk` gets the rest from Flathub, and says
so if Flatpak is missing. Inside a container, such as a Toolbx one, it uses the system's Flatpak.

To build with your system's own libraries instead, run `npm run gtk -- --native`, which also needs
Clang, CMake, Ninja, and GTK 4.24, libadwaita 1.10, libsoup 3 and glycin 2 with their development
files, and compiles the host. It checks for them first, lists what to install and stops.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the app and run it in the SDK, with Metro |
| `npm run gtk -- --mode release` | Build its [Flatpak](/guides/flatpak/), install it and run it |
| `npm run build` | Build its Flatpak to share |
| `npm run typecheck` | Type-check the app |

A new app's `AGENTS.md` tells AI agents these commands, and how to see what the app shows.

## Options

Give the app the ID the desktop will know it by, a reverse domain name you own:

```sh
npm create react-native-gtk MyApp -- --application-id=com.mycompany.MyApp
```

To add Linux to an app you already have, see [native packages](/guides/native-packages/).
