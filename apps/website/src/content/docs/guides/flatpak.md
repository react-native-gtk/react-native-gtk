---
title: Flatpak
description: Build, run and share an app as a Flatpak, on the GNOME runtime.
---

Flatpak is how an app is developed and shipped. `npm run gtk` builds and runs it in the GNOME SDK as
you work on it, and to see it as people will:

```sh
npm run gtk -- --mode release
```

This builds the app for release as a Flatpak on GNOME's runtime, installs it for your user and runs
it. It needs only [Flatpak](https://flatpak.org/setup/): what the build uses, the
GNOME SDK and Flatpak Builder, comes from Flathub the first time, and GTK, libadwaita and Clang come
with them, so your system needs no development packages. In a container, such as a Toolbx one, it
uses the system's Flatpak.

It builds against the prebuilt host, so it compiles only the app. On a system with no prebuilt host,
it compiles the host too, once: a change to the app rebuilds the app, and the host is compiled again
only with a new version of React Native or the platform.

## While developing

`npm run gtk` runs Metro on your system, and builds and runs the app in the SDK, in the project's
directory, so JavaScript changes show at once, and only native changes compile anything. The app has
its Flatpak's permissions, and `.Devel` after its application ID, so it runs next to the installed
one. It stores what it keeps, through GLib's `g_get_user_data_dir()` and the rest, in
`~/.var/app/<id>.Devel`, as `flatpak run` gives the installed app `~/.var/app/<id>`, so it lasts
between runs and stays apart from the installed app's.

It also has the network, to reach Metro, which a Flatpak has only if it asks. Check what uses the
network with `--mode release`, which has the permissions people will get. Without Flatpak, `npm run
gtk` stops and says how to get it.

## Driving it

`npx react-native drive-gtk` runs the development build in a window on a headless desktop of its
own, 1920 by 1080, and drives it with a person's mouse, keyboard and finger, a command at a time, as an AI agent
checking its work does: `start` builds it as `npm run gtk` does, starts Metro unless it runs, and
returns once the app shows; `screenshot`, `tree`, `click`, `type`, `key`, `scroll`, `resize` and
the rest each return once the app has settled; `logs` prints what it logged; `stop` closes it, and the Metro
`start` started. `npx react-native drive-gtk help` lists them. Fast Refresh applies each edit while
it runs.

The desktop is the driver's own headless compositor, in the SDK, with the app in its sandbox,
GNOME's fonts, its emoji and its settings, Mesa's software renderer, and a session bus and an accessibility bus
of its own, so what the app shows depends on neither your desktop nor your GPU, and the app
reaches none of your desktop's portals or settings. The driver answers the Settings,
Notification and FileChooser portals itself: the app reads GNOME's default settings, as on a new
GNOME session, `desktop` shows the notifications and the file dialog the app shows,
`press-notification` presses a notification, or its button, as a person does, and `choose-files`
or `cancel-file-chooser` answers the dialog. Each command says the errors the app logged
since the last. It keeps what it stores in `~/.var/app/<id>.Devel`, as `npm run gtk` does, so the
driven app has the data you left in it, such as a signed-in account. Stop the app `npm run gtk`
runs before `start`, as two instances would share those files. A session nobody drives for an hour
stops, and its app with it (`start --idle-timeout=<minutes>`). Each app's session has a desktop of
its own, named after the app's directory, so agents developing different apps, or the same app in
different worktrees, never drive each other's. Only development builds can be driven. The driver, `@react-native-gtk/driver`, is
among a new app's development dependencies, with `@react-native-gtk/driver-linux-x64`, the
driver built in the SDK, which it runs there.

## Stopping a build

Stopping the command, with Ctrl-C or a signal, stops its Flatpak build. Only one build of an app
runs at a time, in development or for release: another stops and says so, including when a
build outlives a command killed outright (`kill -9`).

## Sharing it

```sh
npm run build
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
reach the network otherwise. The app also gets the permissions its [native
packages](/guides/native-packages/#libraries-the-runtime-lacks) ask for.

## The manifest

Each build writes the manifest to `build/flatpak/<application ID>.json`, from `app.json` and
`package-lock.json` (`npm run build -- --manifest-only` writes it and stops). It is generated, so it isn't committed
or edited. It lists every source with its hash, as the build has no network access: the npm packages
at the versions in the lockfile, for this system only, and the libraries the host builds with.

Its modules go from what changes least to what changes most, as `flatpak-builder` rebuilds a module
and all those after it:

| Module | Contents |
| --- | --- |
| What native packages declare | [Libraries the runtime lacks](/guides/native-packages/#libraries-the-runtime-lacks) |
| `react-native-packages` | The npm packages React Native and the platform need, with the prebuilt host |
| `react-native-gtk-host` | The host, compiled from source, on a system with no prebuilt one |
| `app-packages` | The app's other npm packages |
| The app's name | The app, with its native packages, as a release build |

The npm packages are unpacked as the lockfile places them, without running their install scripts,
and none of the build's files stay in the Flatpak. The app's own packages, which a `file:`
dependency installs from a folder in the app, such as `packages/<name>`, come with the app's
files and are linked into `node_modules`, as npm links them. A package linked from outside the
app's folder can't be, as the Flatpak builds only from that folder. A Flatpak needs `package-lock.json`, so it builds
only from a project installed with npm.

It installs what the desktop knows the app by, as any installed build does, from `app.json`: its
launcher, its D-Bus service, its icon and its metainfo ([What the desktop
shows](/reference/app-json/#what-the-desktop-shows)). The build ends by checking them with
`appstreamcli validate-tree`, as Flathub does, and fails on what Flathub would refuse.
