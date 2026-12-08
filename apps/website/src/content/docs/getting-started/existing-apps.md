---
title: Add Linux to an app
description: Run a React Native app you already have on Linux.
sidebar:
  order: 2
---

You need Node.js and [Flatpak](https://flatpak.org/setup/). React Native GTK's versions follow
React Native's, so your app's `react-native` needs to be the release the platform is for: npm
reports a peer dependency conflict if it isn't.

In your app's folder:

```sh
npm install @react-native-gtk/gtk
npx react-native init-gtk
npx react-native run-gtk
```

`init-gtk` sets the app up:

- an application ID, such as `org.example.MyApp`, which names it on the desktop;
- a metainfo file, which app stores list it by;
- React Native GTK's section of its `AGENTS.md`
  ([for AI agents](/getting-started/quick-start/#for-ai-agents)).

`run-gtk` builds the app and opens it. The first run downloads the GNOME SDK, once.

An app with a `metro.config.js` of its own wraps React Native's config in `withGtk`, which
resolves React Native's modules for gtk, as [Metro and Babel](/reference/app-json/#metro-and-babel)
shows.

For an agent to [run and drive the app](/guides/driving/), add the automation tool too:

```sh
npm install --save-dev @react-native-gtk/automation
```

The app gets no native project of its own, as `android/` and `ios/` are on other platforms: the
platform [builds it](/guides/native-packages/#the-apps-build). [Status](/getting-started/status/)
lists what doesn't work yet.

## TypeScript

The gtk package has its own types for `react-native`, with what gtk adds, such as `Platform.OS`'s
`'gtk'`. An app's `tsconfig.json` takes them by extending its config after React Native's, as a new
app's does:

```json
{
  "extends": ["@react-native/typescript-config", "@react-native-gtk/gtk/typescript-config"]
}
```

An app with `paths` of its own adds
`"react-native": ["./node_modules/@react-native-gtk/gtk/types/types_generated/index.d.ts"]` to them.
