---
title: Flatpak
description: Build, run and share an app as a Flatpak, on the GNOME runtime.
---

Flatpak is how you develop and ship an app. It needs only [Flatpak](https://flatpak.org/setup/):
the GNOME SDK, GTK, libadwaita and the compiler come from Flathub the first time, so your system
needs no development packages.

```sh
npm run gtk                     # develop: runs the app in the SDK, with Metro
npm run gtk -- --mode release   # see it as people will: installs its Flatpak and runs it
npm run build                   # share it: writes build/flatpak/<name>.flatpak
```

The first build compiles only your app, as the host is prebuilt. An app that ships another way,
such as a distribution's package, builds [without Flatpak](/guides/without-flatpak/).

## While developing

`npm run gtk` runs the app in the SDK, with its Flatpak's permissions, and Metro on your system.
JavaScript changes show at once, and only native changes compile anything. What the app stores
lasts between runs, apart from the installed app's.

The development build also has the network, to reach Metro. Check what uses the network with
`--mode release`, which has only the permissions people get.

## Permissions

The app runs in Flatpak's sandbox. It can show a window and use the GPU. It asks for anything else
in `app.json`, with [Flatpak's permissions](https://docs.flatpak.org/en/latest/sandbox-permissions.html):

```json
{
  "gtk": {
    "applicationId": "org.example.MyApp",
    "flatpak": {"finishArgs": ["--share=network"]}
  }
}
```

An app that uses `fetch`, or loads images from the network, needs `--share=network`. The app also
gets the permissions its [native packages](/guides/native-packages/#libraries-the-runtime-lacks)
ask for. Files the user picks in a [file dialog](/guides/file-system/) need no permission.

## Sharing it

`npm run build` writes `build/flatpak/<name>.flatpak`. It installs with `flatpak install <file>`,
which gets the GNOME runtime from Flathub.

The build checks what the app installs for the desktop, its launcher, icon and metainfo, as Flathub
does, and fails on what Flathub would refuse. Write the metainfo before you share the app
([What the desktop shows](/reference/app-json/#what-the-desktop-shows)).

## The manifest

Each build writes the Flatpak manifest to `build/flatpak/<application ID>.json`, from `app.json`
and `package-lock.json`. It's generated, so don't commit or edit it. A Flatpak needs
`package-lock.json`, so install the app's packages with npm.

The app's own packages, in a folder of the app such as `packages/<name>`, build with it. A package
linked from outside the app's folder can't, as the Flatpak builds only from that folder.

Stopping a build, with Ctrl-C, stops its Flatpak build. One build of an app runs at a time.
