import {ActionRow, PreferencesGroup, SwitchRow} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// Preferences groups outside a page, 360 wide from (24, 24), each as tall as
// GTK makes it, 24 apart. Sync, with its title and description, has its rows
// from y 81 to 190: Sync Bookmarks, to y 135, whose switch a click toggles,
// and Last Synced. Devices has its rows apart, as cards: Laptop, from y 254
// to 308, and Phone, from y 320 to 374.
export default function PreferencesGroupScreen() {
  const [sync, setSync] = useState(true);
  return (
    <View style={styles.screen}>
      <PreferencesGroup title="Sync" description="Across your devices">
        <SwitchRow title="Sync Bookmarks" value={sync} onValueChange={setSync} />
        <ActionRow title="Last Synced" subtitle="Today" appearance="property" />
      </PreferencesGroup>
      <PreferencesGroup title="Devices" separateRows>
        <ActionRow title="Laptop" subtitle="This device" />
        <ActionRow title="Phone" subtitle="Seen yesterday" />
      </PreferencesGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 24,
    width: 408,
    backgroundColor: PlatformColor('window-bg-color'),
  },
});
