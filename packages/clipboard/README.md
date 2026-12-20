# @react-native-gtk/clipboard

The clipboard for [React Native GTK](https://react-native-gtk.dev) apps: copying and pasting
text.

```sh
npm install @react-native-gtk/clipboard
```

```tsx
import {Clipboard} from '@react-native-gtk/clipboard';

Clipboard.setString('https://react-native-gtk.dev');
const text = await Clipboard.getString();
```

- [Clipboard](https://react-native-gtk.dev/guides/clipboard/)
- [API reference](https://react-native-gtk.dev/api/clipboard/)

## License

MIT
