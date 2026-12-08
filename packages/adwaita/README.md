# @react-native-gtk/adwaita

libadwaita's components for [React Native GTK](https://react-native-gtk.dev) apps, so they look and
behave as GNOME apps. A new app has it.

```sh
npm install @react-native-gtk/adwaita
```

```tsx
import {ActionRow, BoxedList, HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';

export default function Settings() {
  return (
    <ToolbarView topBar={<HeaderBar title="Settings" />}>
      <BoxedList style={{margin: 24}}>
        <ActionRow title="Language" subtitle="English" />
      </BoxedList>
    </ToolbarView>
  );
}
```

- [Adwaita apps](https://react-native-gtk.dev/guides/adwaita/)
- [API reference](https://react-native-gtk.dev/api/adwaita/)

## License

MIT
