---
title: Icons
description: GNOME's symbolic icons, as components, which follow the theme.
---

`@react-native-gtk/icons` has the 1,112 symbolic icons of GNOME's
[Icon Development Kit](https://gitlab.gnome.org/Teams/Design/icon-development-kit), under its names.
New apps have it. It's JavaScript only, on [`Svg`](/reference/components/#svg), so it works in any GTK
app, with or without libadwaita.

```tsx
import {EditCopyIcon, LoupeIcon, StarIcon} from '@react-native-gtk/icons';

<LoupeIcon />
<EditCopyIcon size={32} color="#1c71d8" />
<StarIcon state={favorite ? 'filled' : 'outline'} />
```

| Prop | |
| --- | --- |
| `size` | Its width and height; by default the theme's normal icon size, as a GTK image's: 16 in GTK's and libadwaita's themes. |
| `color` | Its color. Without one, the text color around it, which follows the theme, dark included. |
| `state` | Which of its states it shows, the first by default. The type lists each icon's own. It moves between them as the icon animates it, if it does. |

It takes a view's props too, such as `style`. With an `accessibilityLabel`, it's an image to
assistive technologies; without one, it's decoration, and what's around it describes it.

## Finding an icon

A component is the icon's name in PascalCase, with `Icon` at the end: `edit-copy` is `EditCopyIcon`.
The package's `icons.json` lists each icon's name, component, keywords and states, to search by what
it shows. What can't start a component's name is spelled out: `3d-box` is `ThreeDBoxIcon`, and
`△-button` is `TriangleButtonIcon`.

## In tabs and sidebars

Give a tab or a sidebar's row an icon with `tabBarIcon` or `sidebarIcon`:

```tsx
<Tab.Screen
  name="Search"
  component={SearchScreen}
  options={{tabBarIcon: LoupeIcon}}
/>
```

libadwaita shows those from the icon theme, to which that adds the icon, from memory, as nothing is
written to disk. `tabBarIconName` and `sidebarIconName` still name what the theme has, such as
`mail-unread-symbolic`.

## Only the icons the app uses

An app has only the icons it imports, as each is a module of its own, which Metro bundles if something
imports it: about 1 KB each, compressed. That's the case in a development build too, so what works there works in
a release build.

A Babel plugin is what makes `import {LoupeIcon} from '@react-native-gtk/icons'` import only that
icon. Metro applies it to an app that depends on the icons, whatever the app's `babel.config.js`
says, with the platform's [default Metro config](/getting-started/quick-start/#metro-and-babel). An
app whose `metro.config.js` starts from React Native's config instead adds it with `withIcons`, and
resets Metro's cache once:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native/metro-config');
const {withIcons} = require('@react-native-gtk/icons/metro');

module.exports = withIcons(getDefaultConfig(__dirname));
```

Without the plugin, or with `import * as Icons`, the app has them all, about 1.6 MB, and a development
build warns of it.

## On screen

Each icon on screen parses its SVG and has a widget of its own: about 0.1 ms to mount and 24 KB, which
is about four times a plain view, and nothing while idle. The first use of each icon costs about
0.2 ms more. That's nothing on a screen of icons, and worth knowing for thousands of them at once, for
which a list mounts only what shows.

## License

The package's code is MIT, and the icons are [CC0](https://creativecommons.org/publicdomain/zero/1.0/),
so apps of any license can use them, with no attribution required.
