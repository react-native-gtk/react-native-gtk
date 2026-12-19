# @react-native-gtk/router

File-based routing for [React Native GTK](https://react-native-gtk.dev) apps: each file in `app/` is
a page, with [Expo Router](https://docs.expo.dev/router/introduction/)'s conventions, on
libadwaita's stacks, tabs and sidebars. It doesn't depend on Expo.

A new app, from `npx create-react-native-gtk@latest`, has it set up.

```tsx
// app/_layout.tsx
import {Stack} from '@react-native-gtk/router';

export default function RootLayout() {
  return <Stack />;
}
```

- [Routing](https://react-native-gtk.dev/guides/routing/)
- [API reference](https://react-native-gtk.dev/api/router/)

## License

MIT
