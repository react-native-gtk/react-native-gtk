import {NoteIcon, StarIcon} from '@react-native-gtk/icons';
import {Sidebar} from '@react-native-gtk/router';

export default function RootLayout() {
  return (
    <Sidebar sidebarTitle="Notes">
      <Sidebar.Screen
        name="index"
        options={{title: 'All Notes', sidebarIcon: NoteIcon, sidebarBadge: 4}}
      />
      <Sidebar.Screen
        name="starred"
        options={{title: 'Starred', sidebarIcon: StarIcon}}
      />
    </Sidebar>
  );
}
