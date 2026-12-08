# @react-native-gtk/file-system

Files and directories for [React Native GTK](https://react-native-gtk.dev) apps: the app's own
directories, and the desktop's file dialog.

```sh
npm install @react-native-gtk/file-system
```

```tsx
import {File, Paths} from '@react-native-gtk/file-system';

const today = new File(Paths.document, 'today.md');
await today.write('# Today\n');
```

- [File system](https://react-native-gtk.dev/guides/file-system/)
- [API reference](https://react-native-gtk.dev/api/file-system/)

## License

MIT
