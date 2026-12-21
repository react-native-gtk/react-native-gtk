---
title: Run an app
description: Run the tests' screens, or another of the repository's apps, from Metro, with Fast Refresh, or from a bundle file.
---

## From Metro

```sh
pnpm start                                         # Metro, in its own terminal
./build/host/tests/bin/host-tests --app=Entries    # a screen of the tests' app
```

Each app runs with an executable of its own, [built by the platform](/guides/native-packages/#the-apps-build)
with its native packages, which knows its name, application ID and window size from `app.json`.
The repository's build builds the tests' app's, whose [screens](/contributing/testing/) are each
an app of their own, run by name with `--app`.

Loaded from Metro, the app reloads when you press <kbd>r</kbd> in Metro's terminal, picks up
code changes with Fast Refresh, and opens React Native DevTools when you press <kbd>j</kbd>. Its
Performance panel records the frames the app draws, with screenshots, and its Network panel
shows the app's HTTP requests and WebSockets, as on Android and iOS.
`--dev-server=HOST:PORT` loads from Metro elsewhere than `localhost:8081`.

The dev menu, which <kbd>d</kbd> in Metro's terminal opens, as <kbd>Ctrl</kbd>+<kbd>M</kbd> does
in the app, unless the app's own shortcuts take it, reloads the app, opens DevTools, turns Fast
Refresh off and on, for the rest of the run, and shows the Element Inspector, as on Android and
iOS. A development build that runs its bundle has the menu too, with what doesn't need Metro.

As on Android and iOS, a development build shows over the app what React Native shows while
developing: LogBox, with warnings and errors as notifications and uncaught errors in its
inspector, symbolicated by Metro; a bar while a bundle loads or reloads, and one with a
Reload button when Fast Refresh disconnects; and a bar with a Resume button while DevTools
pauses the app.

Release builds have none of these, and do not load from Metro: they run a bundle, and an
uncaught JavaScript error ends the app, as on Android and iOS.

## From a bundle

```sh
pnpm bundle:gtk
./build/host/tests/bin/host-tests --bundle=apps/tests/build/index.gtk.bundle --app=Entries
```

`react-native bundle --platform gtk` writes the bundle, and copies its assets next to it,
where the host finds them. In a development build, with both `--bundle` and `--dev-server`,
the bundle is the fallback when Metro is not running.

`--help` lists every option. They are a development build's, which can also run another of
the bundle's apps, by the name it registers: a release build runs the app it was built for,
with its bundle, and takes only GApplication's own options.
