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
    "metainfo": "./metainfo.xml"
  }
}
```

## The app

| Key | What it is |
| --- | --- |
| `name` | The component the app registers, and its executable's name: letters, digits and `_.+-`. Without it, `package.json`'s `name` |
| `displayName` | The app's name for people: its windows' title, its launcher's name, and what the desktop and assistive technologies call it. Without it, `name` |
| `version` | Its version, which `--version` prints. `0.1.0` without it |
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
registers, or `true` for its main component ([`AppWindow`](/api/gtk/app-window/)).
Without it, the app has a single main window.

## What it opens

`gtk.mimeTypes` and `gtk.schemes` are what the app opens, which its launcher declares, so the
desktop offers it for those files and opens those links with it: `"mimeTypes": ["text/markdown"]`,
`"schemes": ["myapp"]` for `myapp://` URLs. With the [router](/guides/routing/#errors-urls-hooks-and-windows), a URL of the
app's scheme opens its page.

The app gets them through [`Linking`](https://reactnative.dev/docs/linking): a file as its
`file://` URI, and a URL as it is. `getInitialURL` gives the first the app launched with, and the
others come as `url` events, none lost while the app starts:

```tsx
useEffect(() => {
  Linking.getInitialURL().then(url => url != null && open(url));
  const subscription = Linking.addEventListener('url', ({url}) => open(url));
  return () => subscription.remove();
}, []);
```

## What the desktop shows

What the desktop knows the app by is installed with it, when it has an application ID:

| Key | What it is |
| --- | --- |
| `gtk.icon` | Its icon, an SVG in the app, such as `./assets/icon.svg`, which its launcher and its windows show. [App Icon Preview](https://flathub.org/apps/org.gnome.design.AppIconPreview) makes one as GNOME's apps have them |
| `gtk.categories` | Where launchers list it, from the [Desktop Menu Specification's categories](https://specifications.freedesktop.org/menu-spec/latest/category-registry.html), such as `["Office"]`. A metainfo needs them, here or in its own `<categories>`, as Flathub checks |
| `gtk.metainfo` | Its [metainfo](https://www.freedesktop.org/software/appstream/docs/chap-Quickstart.html#sect-Quickstart-DesktopApps), an XML file in the app, such as `./metainfo.xml`, which software stores such as GNOME Software and Flathub list it by. An app without one has none |

The metainfo is the app's store listing, a file of its own, installed as it is: its `<id>` is
the application ID, its `<launchable>` is `<application ID>.desktop`, and its `<name>` and
newest `<release>` are the app's `displayName` and `version`, kept in step by hand.

A new app starts with one, `metainfo.xml`, which `npx react-native init-gtk` writes from
`app.json` and `package.json`'s `homepage` and `license`, if the app names none, with
`["Utility"]` for `gtk.categories` if the app has none: write its summary, its description and its
developer, which it leaves for the app's own. A metainfo
Flathub takes looks like this:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>org.example.MyApp</id>
  <metadata_license>CC0-1.0</metadata_license>
  <project_license>MIT</project_license>
  <name>My App</name>
  <summary>Write notes</summary>
  <description>
    <p>Write notes in plain text, keep them in folders, and find them again by any word they have.</p>
  </description>
  <developer id="org.example">
    <name>Example</name>
  </developer>
  <url type="homepage">https://example.org/my-app</url>
  <launchable type="desktop-id">org.example.MyApp.desktop</launchable>
  <categories>
    <category>Office</category>
  </categories>
  <content_rating type="oars-1.1"/>
  <releases>
    <release version="1.0.0" date="2026-12-06"/>
  </releases>
</component>
```

A listing on Flathub has more: screenshots, branding colors and release notes, as its
[guidelines](https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines) ask.

Building the app's Flatpak checks what it installs for the desktop, as Flathub does, with
`appstreamcli validate-tree`: its metainfo, its launcher and its icon, and that they agree.

## Its Flatpak

`gtk.flatpak.finishArgs` are the [permissions](https://docs.flatpak.org/en/latest/sandbox-permissions.html)
the app's Flatpak asks for, beside those its native packages ask for, such as
`["--share=network"]`. See [Flatpak](/guides/flatpak/#permissions).
