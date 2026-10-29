---
title: Run an app
description: Run an app from Metro, with Fast Refresh, or from a bundle file.
sidebar:
  order: 3
---

## From Metro

```sh
pnpm start                              # Metro, in its own terminal
./build/host/rngtk-host Playground      # the app registered as "Playground"
```

Loaded from Metro, the app reloads when you press <kbd>r</kbd> in Metro's terminal, picks up
code changes with Fast Refresh, and opens React Native DevTools when you press <kbd>j</kbd>.
`--dev-server=HOST:PORT` loads from Metro elsewhere than `localhost:8081`.

As on Android and iOS, a development build shows over the app what React Native shows while
developing: LogBox, with warnings and errors as notifications and uncaught errors in its
inspector, symbolicated by Metro; a banner while a bundle loads or reloads; and a bar with a
Resume button while DevTools pauses the app.

Release builds have none of these, and do not load from Metro: they run a bundle, and an
uncaught JavaScript error ends the app, as on Android and iOS.

## From a bundle

```sh
pnpm bundle:gtk
./build/host/rngtk-host --bundle=apps/playground/build/index.gtk.bundle Playground
```

`react-native bundle --platform gtk` writes the bundle, and copies its assets next to it,
where the host finds them. In a development build, with both `--bundle` and `--dev-server`,
the bundle is the fallback when Metro is not running.

`rngtk-host --help` lists every option. They are a development build's: a release build runs
the app it was built for, with its bundle, and takes only GApplication's own options.

## With the app's own executable

An app with a [native project](/guides/native-packages/) has an executable of its own, which
runs it with its native packages, and knows its name, application ID and window size from
`app.json`. The host's build builds the playground's:

```sh
./build/host/playground/bin/Playground      # from Metro, as a development build
```
