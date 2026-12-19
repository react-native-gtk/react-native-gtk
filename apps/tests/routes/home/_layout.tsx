import {Button} from '@react-native-gtk/widgets';
import {
  DaytimeSunriseIcon,
  DaytimeSunsetIcon,
  HeartIcon,
  MediaPlaylistShuffleIcon,
  MusicArtistIcon,
  MusicNoteIcon,
  MusicNoteSingleIcon,
  MusicPlaylistIcon,
} from '@react-native-gtk/icons';
import {Sidebar} from '@react-native-gtk/router';

import {NowPlaying} from '../../support/home/NowPlaying';
import {PlayerProvider} from '../../support/home/Player';

export default function MusicLayout() {
  return (
    <PlayerProvider>
      <Sidebar sidebarTitle="Music" screenOptions={{bottomBar: () => <NowPlaying />}}>
        <Sidebar.Screen
          name="index"
          options={{
            title: 'Albums',
            sidebarIcon: MusicNoteIcon,
            headerRight: () => (
              <Button icon={MediaPlaylistShuffleIcon} tooltip="Shuffle" appearance="flat" />
            ),
          }}
        />
        <Sidebar.Screen name="artists" options={{title: 'Artists', sidebarIcon: MusicArtistIcon}} />
        <Sidebar.Screen name="songs" options={{title: 'Songs', sidebarIcon: MusicNoteSingleIcon}} />
        <Sidebar.Screen
          name="playlists"
          options={{title: 'Playlists', sidebarIcon: MusicPlaylistIcon, sidebarBadge: 2}}
        />
        <Sidebar.Screen
          name="liked"
          options={{
            title: 'Liked Songs',
            sidebarIcon: HeartIcon,
            sidebarStartsSection: true,
            sidebarSectionTitle: 'Your Mixes',
          }}
        />
        <Sidebar.Screen
          name="morning-run"
          options={{title: 'Morning Run', sidebarIcon: DaytimeSunriseIcon}}
        />
        <Sidebar.Screen
          name="late-night"
          options={{title: 'Late Night', sidebarIcon: DaytimeSunsetIcon}}
        />
      </Sidebar>
    </PlayerProvider>
  );
}
