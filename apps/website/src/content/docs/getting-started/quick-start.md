---
title: Quick start
description: Create a native Linux app and run it, in a few commands.
sidebar:
  order: 2
---

```sh
npm create react-native-gtk
cd MyApp
npm run gtk
```

It asks for your app's name and application ID, then creates an app with libadwaita and its navigation, builds it, and opens it with
[Metro](https://metrobundler.dev/), so what you change in `app/` shows at once, as each file there is a
[route](/guides/routing/). It builds and runs in
Flatpak's GNOME SDK, whatever your distribution ships. The first run downloads the SDK, once, and
then compiles only your app's own code and its native packages, such as the Adwaita package's few
files, as the host is prebuilt.

While it runs, the terminal shows how bundling goes and what the app logs, and takes these keys:

| Key | What it does |
| --- | --- |
| <kbd>r</kbd> | Reload the app |
| <kbd>j</kbd> | Open React Native DevTools |
| <kbd>q</kbd> | Quit the app and Metro |

It hides the host's own log, unless something goes wrong. `npm run gtk -- --verbose` shows all of it.

## What you need

Node.js and [Flatpak](https://flatpak.org/setup/). `npm run gtk` gets the rest from Flathub, and says
so if Flatpak is missing. Inside a container, such as a Toolbx one, it uses the system's Flatpak.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the app and run it in the SDK, with Metro |
| `npm run gtk -- --mode release` | Build its [Flatpak](/guides/flatpak/), install it and run it |
| `npm run build` | Build its Flatpak to share |
| `npm run typecheck` | Type-check the app |

A new app's `AGENTS.md` tells AI agents these commands, and how to see what the app shows.

## Options

It asks only for what you don't give it. The application ID is what the desktop knows the app by, a
reverse domain name you own. With `--yes`, or without a terminal, as in a script, it asks nothing and
takes the defaults:

```sh
npm create react-native-gtk MyApp -- --application-id=com.mycompany.MyApp
npm create react-native-gtk MyApp -- --yes
```

To add Linux to an app you already have, see [native packages](/guides/native-packages/).
