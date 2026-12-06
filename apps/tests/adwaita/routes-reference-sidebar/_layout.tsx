import {Button} from '@react-native-gtk/gtk/components';
import {
  MediaPlaylistShuffleIcon,
  MusicArtistIcon,
  MusicNoteIcon,
  MusicPlaylistIcon,
} from '@react-native-gtk/icons';
import {Sidebar} from '@react-native-gtk/router';

export default function MusicLayout() {
  return (
    <Sidebar sidebarTitle="Music">
      <Sidebar.Screen
        name="index"
        options={{
          title: 'Albums',
          sidebarIcon: MusicNoteIcon,
          headerRight: () => (
            <Button
              icon={MediaPlaylistShuffleIcon}
              appearance="flat"
              accessibilityLabel="Shuffle"
            />
          ),
        }}
      />
      <Sidebar.Screen name="artists" options={{title: 'Artists', sidebarIcon: MusicArtistIcon}} />
      <Sidebar.Screen
        name="playlists"
        options={{title: 'Playlists', sidebarIcon: MusicPlaylistIcon, sidebarBadge: 2}}
      />
    </Sidebar>
  );
}
