# @react-native-gtk/widgets

GTK's and libadwaita's widgets as components for [React Native GTK](https://react-native-gtk.dev)
apps, with the names GTK gives them, such as `HeaderBar`, `ListBox` and `ContextMenu`. A new app
has it.

```sh
npm install @react-native-gtk/widgets
```

```tsx
import {ActionRow, BoxedList, HeaderBar, ToolbarView} from '@react-native-gtk/widgets';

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

- [Widgets](https://react-native-gtk.dev/guides/widgets/)
- [API reference](https://react-native-gtk.dev/api/widgets/)

## License

MIT
