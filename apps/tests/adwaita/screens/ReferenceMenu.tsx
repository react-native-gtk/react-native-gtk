import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {MenuButton, Shortcuts} from '@react-native-gtk/gtk/components';
import {OpenMenuIcon} from '@react-native-gtk/icons';
import {StyleSheet, View} from 'react-native';

import {albums} from '../reference';

// The music app the API reference shows on MenuButton's and Shortcuts'
// pages: a header bar titled Music, with the main menu at its end, at
// (737, 23), which the scenarios open: Preferences and Keyboard
// Shortcuts, with their shortcuts beside them, and About Music, then Show
// Lyrics, checked. The albums' titles are below. Run with the Adwaita
// package.
export default function ReferenceMenuScreen() {
  return (
    <Shortcuts
      shortcuts={{'<Control>comma': () => {}, '<Control>question': () => {}}}
      style={styles.screen}>
      <ToolbarView
        topBar={
          <HeaderBar
            title="Music"
            end={
              <MenuButton
                primary
                icon={OpenMenuIcon}
                accessibilityLabel="Main Menu"
                menu={[
                  [
                    {label: 'Preferences', shortcut: '<Control>comma'},
                    {label: 'Keyboard Shortcuts', shortcut: '<Control>question'},
                    {label: 'About Music'},
                  ],
                  [{label: 'Show Lyrics', checked: true}],
                ]}
              />
            }
          />
        }>
        <View style={styles.page}>
          {albums.map(album => (
            <Text key={album.title} variant="heading">
              {album.title}
            </Text>
          ))}
        </View>
      </ToolbarView>
    </Shortcuts>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  page: {flex: 1, padding: 24, gap: 16},
});
