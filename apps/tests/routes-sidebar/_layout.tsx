import {ArchiveExtractIcon, MailUnreadIcon} from '@react-native-gtk/icons';
import {Sidebar} from '@react-native-gtk/router';

// A sidebar with the inbox and the archive, not a message.
export default function MailLayout() {
  return (
    <Sidebar sidebarTitle="Mail">
      <Sidebar.Screen name="index" options={{title: 'Inbox', sidebarIcon: MailUnreadIcon}} />
      <Sidebar.Screen
        name="archive"
        options={{title: 'Archive', sidebarIcon: ArchiveExtractIcon}}
      />
      <Sidebar.Screen name="[message]" options={{title: 'Message', sidebarHidden: true}} />
    </Sidebar>
  );
}
