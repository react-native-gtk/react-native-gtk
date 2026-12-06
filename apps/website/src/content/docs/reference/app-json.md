---
title: App configuration
description: What an app's app.json and package.json say about it on GTK, which its build is made of.
---

An app has no native project of its own. The platform builds it from what `app.json` and
`package.json` say about it, with the [native packages](/guides/native-packages/) among its
dependencies, so a new version of the platform changes no file of the app's.

```json
{
  "name": "MyApp",
  "displayName": "My App",
  "version": "1.0.0",
  "gtk": {
    "applicationId": "org.example.MyApp",
    "window": {"width": 800, "height": 600, "minimumWidth": 360, "minimumHeight": 294},
    "icon": "./assets/icon.svg",
    "categories": ["Office"],
    "summary": "Write notes",
    "description": ["Write notes, and find them again."]
  }
}
```

## The app

| Key | What it is |
| --- | --- |
| `name` | The component the app registers, and its executable's name: letters, digits and `_.+-`. Without it, `package.json`'s `name` |
| `displayName` | The app's name for people: its windows' title, its launcher's name, and what the desktop and assistive technologies call it. Without it, `name` |
| `version` | Its version, which `--version` prints and its metainfo's release gives. `0.1.0` without it |
| `gtk.applicationId` | Its [application ID](https://developer.gnome.org/documentation/tutorials/application-id.html), a reverse domain name such as `org.example.MyApp`, which the desktop knows it by. A Flatpak needs one |

`package.json`'s `main` is the file the app starts from, or `index.js` without one.

With an application ID, launching the app again shows the running app's active window rather
than a second one.

## Its window

`gtk.window` gives the size a window opens at, `width` by `height`, 800 by 600 without them,
and the least size the user can resize it to, `minimumWidth` by `minimumHeight`, in logical
pixels, its title bar included. Unlike GTK's widgets, React Native's layout gives the window no
minimum size, so give the least size the app's screens fit in: GNOME's apps fit 360 by 294, and
an Adwaita app's window is at least 360 by 200 without one.

`gtk.newWindow` is the component GNOME Shell's "New Window" opens a window of: one the app
registers, or `true` for its main component ([`AppWindow`](/reference/components/#appwindow)).
Without it, the app has a single main window.

## What it opens

`gtk.mimeTypes` and `gtk.schemes` are what the app opens, which its launcher declares, so the
desktop offers it for those files and opens those links with it: `"mimeTypes": ["text/markdown"]`,
`"schemes": ["myapp"]` for `myapp://` URLs. The app gets them through
[`Linking`](/reference/components/#linking).

## What the desktop shows

What the desktop knows the app by is installed with it, when it has an application ID:

| Key | What it is |
| --- | --- |
| `gtk.icon` | Its icon, an SVG in the app, such as `./assets/icon.svg`, which its launcher and its windows show. [App Icon Preview](https://flathub.org/apps/org.gnome.design.AppIconPreview) makes one as GNOME's apps have them |
| `gtk.categories` | Where launchers list it, from the [Desktop Menu Specification's categories](https://specifications.freedesktop.org/menu-spec/latest/category-registry.html), such as `["Office"]`. `["Utility"]` without it |
| `gtk.summary` | What it does, in a few words, which software stores such as GNOME Software and Flathub show under its name |
| `gtk.description` | What it does, in paragraphs, a string each |

The summary and the description make its metainfo, which software stores list it by, with its
`displayName`, its `version`, the day it's built (`SOURCE_DATE_EPOCH`'s, if set), and
`package.json`'s `homepage`, which the metainfo needs too, and `license`. An app without a
summary has no metainfo.

A store listing has more than that: screenshots, a content rating, the developer, release notes
and translations, as [Flathub asks](https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines).
For those, write the app's own [metainfo](https://www.freedesktop.org/software/appstream/docs/chap-Quickstart.html#sect-Quickstart-DesktopApps)
and name it in `gtk.metainfo`, in place of `gtk.summary` and `gtk.description`:

```json
"gtk": {
  "applicationId": "org.example.MyApp",
  "metainfo": "./metainfo.xml"
}
```

It's installed as it is, so its `<id>` is the application ID, its `<launchable>` is
`<application ID>.desktop`, and its `<releases>` are the app's own.

Building the app's Flatpak checks what it installs for the desktop, as Flathub does, with
`appstreamcli validate-tree`: its metainfo, its launcher and its icon, and that they agree.

## Its Flatpak

`gtk.flatpak.finishArgs` are the [permissions](https://docs.flatpak.org/en/latest/sandbox-permissions.html)
the app's Flatpak asks for, beside those its native packages ask for, such as
`["--share=network"]`. See [Flatpak](/guides/flatpak/#permissions).
