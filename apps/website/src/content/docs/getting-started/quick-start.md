---
title: Quick start
description: Create a native Linux app and run it, in a few commands.
sidebar:
  order: 2
---

```sh
npm create react-native-gtk
cd my-app
npm run gtk
```

It asks for your project's name, such as `my-app`, the app's name as people see it, such as My
App, and its application ID, then creates an app with libadwaita and its navigation, builds it, and opens it with
[Metro](https://metrobundler.dev/), so what you change in `app/` shows at once, as each file there is a
[route](/guides/routing/). It builds and runs in
Flatpak's GNOME SDK, whatever your distribution ships. The first run downloads the SDK, once, and
then compiles only your app's own code and its native packages, such as the Adwaita package's few
files, as the host is prebuilt. Its root layout, `app/_layout.tsx`, binds GNOME's standard
shortcuts, Ctrl+Q to quit and Ctrl+W to close the window ([`AppWindow`](/reference/components/#appwindow)),
for you to keep or change.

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
| `npx react-native drive-gtk start` | Run it on a headless desktop, and [drive it](/guides/flatpak/#driving-it) a command at a time |
| `npm run build` | Build its Flatpak to share |
| `npm test` | Run its [tests](/guides/testing-apps/), with Jest |
| `npm run typecheck` | Type-check the app |

A new app's `AGENTS.md` tells AI agents how React Native GTK apps are written, these commands, and
how to drive the app to see what it shows, and points them to these docs, which the platform's
package ships, for the version installed, in `node_modules/@react-native-gtk/gtk/docs/`.
`CLAUDE.md` imports it, for Claude Code. What it says is React Native GTK's section, between its
`BEGIN:react-native-gtk` and `END:react-native-gtk` markers; write the app's own below it.
`npm run gtk` and `drive-gtk start` replace the section with the installed version's, so it follows
an upgrade, and keep the rest. Remove the section to keep it out: they never add one.

A new app's `metainfo.xml` is what software stores such as GNOME Software and Flathub list it by:
write its summary, its description and its developer before sharing it
([What the desktop shows](/reference/app-json/#what-the-desktop-shows)).

## Metro and Babel

A new app has no `metro.config.js` or `babel.config.js`, as an Expo app has none. The CLI runs Metro
with the platform's default config, which is React Native's, with the [router](/guides/routing/) and
the [icons](/guides/icons/) for an app that depends on them, and Metro compiles the app with React
Native's Babel preset. To change either, add the file, starting from the default:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');

module.exports = getDefaultConfig(__dirname);
```

```js
// babel.config.js, with @react-native/babel-preset in the app's devDependencies
module.exports = {
  presets: ['module:@react-native/babel-preset'],
};
```

Metro reads them when `npm run gtk` starts it, and keeps what it compiled before a change to the
Babel config until its cache is reset.

## Options

It asks only for what you don't give it. The project's name names its directory, its package and
its executable: letters, digits, `-` and `_`. The app's name, its `displayName` in `app.json`, is
what its window and launcher show. The application ID is what the desktop knows the app by, a
reverse domain name you own. Both default to the project's name's words: `my-app` gives My App and
`org.example.MyApp`. With `--yes`, or without a terminal, as in a script, it asks nothing and takes
the defaults:

```sh
npm create react-native-gtk my-app -- --display-name="My App" --application-id=com.mycompany.MyApp
npm create react-native-gtk my-app -- --yes
```

To add Linux to an app you already have, see [native packages](/guides/native-packages/).
