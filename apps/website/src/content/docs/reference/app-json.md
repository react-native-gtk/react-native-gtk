---
title: App configuration
description: What an app's app.json says about it on GTK, which its build is made from.
---

An app has no native project of its own. The platform builds it from `app.json` and the
[native packages](/guides/native-packages/) among its dependencies, so a new version of the
platform changes no file of yours.

```json
{
  "name": "MyApp",
  "displayName": "My App",
  "version": "1.0.0",
  "gtk": {
    "applicationId": "org.example.MyApp",
    "window": {"width": 800, "height": 600, "minimumWidth": 360, "minimumHeight": 294, "titleBar": false},
    "icon": "./assets/icon.svg",
    "categories": ["Office"],
    "metainfo": "./metainfo.xml",
    "flatpak": {"finishArgs": ["--share=network"]}
  }
}
```

## The app

| Key | What it is |
| --- | --- |
| `name` | The component the app registers, and its executable's name: letters, digits and `_.+-`. Without it, `package.json`'s `name` |
| `displayName` | The app's name for people: its windows' title, its launcher's name, and what assistive technologies call it. Without it, `name` |
| `version` | Its version. `0.1.0` without it |
| `gtk.applicationId` | Its [application ID](https://developer.gnome.org/documentation/tutorials/application-id.html), a reverse domain name you own, which the desktop knows it by. Building the app needs one. Launching the app again shows its window rather than a second one |

## Its window

| Key | What it is |
| --- | --- |
| `gtk.window.width`, `height` | The size a window opens at, in logical pixels. 800 by 600 without them |
| `gtk.window.minimumWidth`, `minimumHeight` | The least size the user can resize it to. React Native's layout gives none, so give the size your screens fit in: GNOME's apps fit 360 by 294 |
| `gtk.window.titleBar` | Whether a window has a title bar, with its title and the window's controls, above your app. `true` without it. Set it to `false` when every screen shows its own [`HeaderBar`](/api/widgets/header-bar/), as GNOME's apps do: a development build reports a `HeaderBar` under the title bar. A screen without one then has no close button. A window [`AppWindow.open`](/api/gtk/app-window/) opens can say otherwise |
| `gtk.newWindow` | The component GNOME Shell's New Window opens a window of, or `true` for the main one ([`AppWindow`](/api/gtk/app-window/)). Without it, the app has a single window |

## What it opens

| Key | What it is |
| --- | --- |
| `gtk.mimeTypes` | The files the desktop offers to open with it, such as `["text/markdown"]` |
| `gtk.schemes` | The URL schemes it opens, such as `["myapp"]` for `myapp://` URLs. With the [router](/guides/routing/#errors-urls-hooks-and-windows), they open their page |

The app gets them through [`Linking`](https://reactnative.dev/docs/linking): a file as its
`file://` URI, and a URL as it is, none lost while the app starts:

```tsx
useEffect(() => {
  Linking.getInitialURL().then(url => url != null && open(url));
  const subscription = Linking.addEventListener('url', ({url}) => open(url));
  return () => subscription.remove();
}, []);
```

## What the desktop shows

| Key | What it is |
| --- | --- |
| `gtk.icon` | Its icon, an SVG, which its launcher and windows show. [App Icon Preview](https://flathub.org/apps/org.gnome.design.AppIconPreview) makes one as GNOME's apps have them |
| `gtk.categories` | Where launchers list it, from the [Desktop Menu Specification](https://specifications.freedesktop.org/menu-spec/latest/category-registry.html), such as `["Office"]` |
| `gtk.metainfo` | Its [metainfo](https://www.freedesktop.org/software/appstream/docs/chap-Quickstart.html#sect-Quickstart-DesktopApps), which software stores such as GNOME Software and Flathub list it by |

A new app starts with a `metainfo.xml`. Write its summary, its description and its developer
before you share the app, and keep its `<name>` and newest `<release>` in step with `displayName`
and `version`. Flathub's [guidelines](https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines)
say what a listing has. Building the Flatpak checks the metainfo, the launcher and the icon, as
Flathub does.

## Its Flatpak

| Key | What it is |
| --- | --- |
| `gtk.flatpak` | `false` builds, runs and ships the app with the system's libraries, [without Flatpak](/guides/without-flatpak/) |
| `gtk.flatpak.finishArgs` | The [permissions](/guides/flatpak/#permissions) the app's Flatpak asks for, such as `["--share=network"]` |

## Metro and Babel

A new app has no `metro.config.js` or `babel.config.js`, as an Expo app has none: the CLI gives
Metro the platform's, which is React Native's, made to bundle for gtk, with the router and the
icons. To change one, add the file, starting from the default:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');

module.exports = getDefaultConfig(__dirname);
```

A config that doesn't start from it, such as one an app already has for Android and iOS, wraps
React Native's in `withGtk`, from the same module, which resolves React Native's modules for gtk:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native/metro-config');
const {withGtk} = require('@react-native-gtk/gtk/metro-config');

module.exports = withGtk(getDefaultConfig(__dirname));
```

```js
// babel.config.js, with @react-native/babel-preset in the app's devDependencies
module.exports = {
  presets: ['module:@react-native/babel-preset'],
};
```
