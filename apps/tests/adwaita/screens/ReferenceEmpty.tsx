import {HeaderBar, StatusPage, ToolbarView} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {MusicPlaylistIcon} from '@react-native-gtk/icons';

// The empty playlists the API reference shows on StatusPage's page: a header
// bar titled Playlists, and below it a status page, centered, with the
// playlist icon, No Playlists, a description, and a New Playlist button.
// Run with the Adwaita package.
export default function ReferenceEmptyScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Playlists" />}>
      <StatusPage
        icon={MusicPlaylistIcon}
        title="No Playlists"
        description="Playlists you make show here">
        <Button title="New Playlist" appearance="suggested" shape="pill" />
      </StatusPage>
    </ToolbarView>
  );
}
