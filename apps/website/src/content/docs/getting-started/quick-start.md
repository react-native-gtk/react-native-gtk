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
[Metro](https://metrobundler.dev/), so what you change in `App.tsx` shows at once. The first build
takes seconds, as a prebuilt host means it compiles only your app's own code.

## What you need

Node.js, Clang, CMake, Ninja, and GTK 4.24, libadwaita 1.10, libsoup 3 and glycin 2 with their
development files. To check your system:

```sh
npm run doctor
```

It lists what's missing, and how to install it where it knows how. `npm run gtk` checks too, and
stops with the same explanation.

If the prebuilt host can't run on your system, `doctor` says so, and the first build compiles it
from source, which takes several minutes.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the app and run it, with Metro |
| `npm run gtk:release` | Build for release and run it |
| `npm run doctor` | Check this system can build it |
| `npm run typecheck` | Type-check the app |

A new app's `AGENTS.md` tells AI agents these commands, and how to see what the app shows.

## Options

Give the app the ID the desktop will know it by, a reverse domain name you own:

```sh
npm create react-native-gtk MyApp -- --application-id=com.mycompany.MyApp
```

To add Linux to an app you already have, see [native packages](/guides/native-packages/).
