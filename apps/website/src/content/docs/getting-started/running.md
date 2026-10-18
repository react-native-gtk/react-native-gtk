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

## From a bundle

```sh
pnpm bundle:gtk
./build/host/rngtk-host --bundle=apps/playground/build/index.gtk.bundle Playground
```

`react-native bundle --platform gtk` writes the bundle, and copies its assets next to it,
where the host finds them. With both `--bundle` and `--dev-server`, the bundle is the
fallback when Metro is not running.

`rngtk-host --help` lists every option.
