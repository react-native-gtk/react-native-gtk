---
title: Icons
description: GNOME's symbolic icons, as components that follow the theme.
---

`@react-native-gtk/icons` has GNOME's 1,112 symbolic icons, as components. New apps have it.

```tsx
import {EditCopyIcon, LoupeIcon, StarIcon} from '@react-native-gtk/icons';

<LoupeIcon />
<EditCopyIcon size={32} color="#1c71d8" />
<StarIcon state={favorite ? 'filled' : 'outline'} />
```

An icon is 16 pixels by default, in the text color around it, so it follows dark mode. Some have
states, which they animate between. [`IconProps`](/api/icons/#iconprops) has every prop.

Give an icon an `accessibilityLabel` when it means something on its own. Without one, it's
decoration.

## Finding one

[The icon gallery](/icons/) shows every icon: search by name or keyword, and copy its
import. A component is the icon's name in PascalCase, with `Icon` at the end: `edit-copy` is
`EditCopyIcon`.

## In tabs and sidebars

Tabs, sidebars and buttons take an icon:

```tsx
<Button icon={LoupeIcon} tooltip="Search" />
<Tabs.Screen name="search" options={{tabBarIcon: LoupeIcon}} />
```

They show it from the icon theme, by its name with `-symbolic` at the end, such as
`loupe-symbolic`. Where the user's theme has an icon of its own by that name, such as Adwaita's
`folder-symbolic`, they show the theme's, as GNOME's apps do.

## Size

An app has only the icons it imports, about 1 KB each, in development builds too. Metro does it
with a Babel plugin. An app with its own `metro.config.js` adds it with `withIcons`, from
`@react-native-gtk/icons/metro`. Without it, or with `import * as Icons`, the app has all of them,
about 1.6 MB.

The icons are [CC0](https://creativecommons.org/publicdomain/zero/1.0/), so apps of any license
can use them, with no attribution.
