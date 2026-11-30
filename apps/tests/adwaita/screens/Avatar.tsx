import {Avatar, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {PeopleIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

const SERVER = 'http://127.0.0.1:47613';

// Avatars in rows from (24, 24), 16 apart. The first row has the same initials
// at 24, 32, 48, 64 and 80 pixels. The second, at 64 pixels, has other names'
// initials and colors, the default icon, a group's icon, a photo, and a photo
// that fails to load, which keeps its initials. Below them, a button that
// removes the photo, from (24, 200) to (161, 234), after which the avatar shows
// its initials.
export default function AvatarScreen() {
  const [photo, setPhoto] = useState(true);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        {[24, 32, 48, 64, 80].map(size => (
          <Avatar key={size} size={size} text="Ada Lovelace" showInitials />
        ))}
      </View>
      <View style={styles.row}>
        <Avatar size={64} text="Grace Hopper" showInitials />
        <Avatar size={64} text="Alan Turing" showInitials />
        <Avatar size={64} text="Margaret Hamilton" />
        <Avatar size={64} text="Hackers" icon={PeopleIcon} />
        <Avatar
          size={64}
          text="Radia Perlman"
          showInitials
          image={photo ? {uri: `${SERVER}/assets/photo.jpg`} : undefined}
        />
        <Avatar
          size={64}
          text="Katherine Johnson"
          showInitials
          image={{uri: `${SERVER}/assets/missing.jpg`}}
        />
      </View>
      <View style={styles.row}>
        <Button title="Remove Photo" onPress={() => setPhoto(false)} />
        <Text>{photo ? 'With a photo' : 'Without a photo'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 16,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 16},
});
