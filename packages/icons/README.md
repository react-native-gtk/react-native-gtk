# @react-native-gtk/icons

GNOME's symbolic icons, as components for [React Native GTK](https://react-native-gtk.dev) apps.
They follow the theme, and an app has only the ones it imports.

```sh
npm install @react-native-gtk/icons
```

```tsx
import {LoupeIcon} from '@react-native-gtk/icons';

<LoupeIcon />;
```

An app with its own `metro.config.js` adds `withIcons`, from `@react-native-gtk/icons/metro`.

- [Icons](https://react-native-gtk.dev/guides/icons/)
- [Icon gallery](https://react-native-gtk.dev/icons/)
- [API reference](https://react-native-gtk.dev/api/icons/)

## License

The code is MIT. The icons, from GNOME's Icon Development Kit, are CC0: see `LICENSE-icons.md`.
