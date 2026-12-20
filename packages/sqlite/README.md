# @react-native-gtk/sqlite

SQLite databases for [React Native GTK](https://react-native-gtk.dev) apps, in the app's own data
directory, and a key-value store for small values, such as settings.

```sh
npm install @react-native-gtk/sqlite
```

```tsx
import {openDatabaseSync} from '@react-native-gtk/sqlite';
import {Storage} from '@react-native-gtk/sqlite/kv-store';

const db = openDatabaseSync('app.db');
await db.migrate(['CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)']);
await db.run('INSERT INTO notes (text) VALUES (?)', ['Milk']);
const notes = await db.all<{id: number; text: string}>('SELECT * FROM notes');

Storage.setItemSync('theme', 'dark');
```

- [Storage](https://react-native-gtk.dev/guides/storage/)
- [API reference](https://react-native-gtk.dev/api/sqlite/)

## License

MIT
