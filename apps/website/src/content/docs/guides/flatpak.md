---
title: Flatpak
description: Build, run and share an app as a Flatpak, on the GNOME runtime.
---

Flatpak is the recommended way to ship an app. A new project has what it needs:

```sh
npm run flatpak
```

This builds the app as a Flatpak on GNOME's runtime, installs it for your user and runs it, as
people will run it. It needs only [Flatpak](https://flatpak.org/setup/): what the build uses, the
GNOME SDK and Flatpak Builder, comes from Flathub the first time, and GTK, libadwaita and Clang come
with them, so your system needs no development packages. In a container, such as a Toolbx one, it
uses the system's Flatpak.

The first build compiles the host, which takes a while. Later builds compile only what changed: a
change to the app rebuilds the app, and the host is compiled again only with a new version of
React Native or the platform.

## Sharing it

```sh
npm run flatpak -- --bundle
```

This writes `build/flatpak/<name>.flatpak`, which installs with `flatpak install <file>`, and which
gets the runtime from Flathub.

## Permissions

The app runs in Flatpak's sandbox. It can show a window and use the GPU. It asks for anything else
it needs in `app.json`, with [Flatpak's
permissions](https://docs.flatpak.org/en/latest/sandbox-permissions.html):

```json
{
  "gtk": {
    "applicationId": "org.example.MyApp",
    "flatpak": {"finishArgs": ["--share=network"]}
  }
}
```

An app that uses `fetch` or loads images from the network needs `--share=network`, as it can't
reach the network otherwise.

## The manifest

Each build writes the manifest to `build/flatpak/<application ID>.json`, from `app.json` and
`package-lock.json` (`--manifest-only` writes it and stops). It is generated, so it isn't committed
or edited. It lists every source with its hash, as the build has no network access: the npm packages
at the versions in the lockfile, for this system only, and the libraries the host builds with.

Its modules go from what changes least to what changes most, as `flatpak-builder` rebuilds a module
and all those after it:

| Module | Contents |
| --- | --- |
| `react-native-packages` | The npm packages React Native and the platform need |
| `react-native-gtk-host` | The host, compiled from source, and laid out as its prebuilt package |
| `app-packages` | The app's other npm packages |
| The app's name | The app, with its native packages, as a release build |

The npm packages are unpacked as the lockfile places them, without running their install scripts,
and none of the build's files stay in the Flatpak. A Flatpak needs `package-lock.json`, so it builds
only from a project installed with npm.

It uses `gtk/app.desktop.in`, `gtk/app.service.in` and `gtk/app.metainfo.xml.in`, as any installed
build does: see [native packages](/guides/native-packages/) for what to fill in.
