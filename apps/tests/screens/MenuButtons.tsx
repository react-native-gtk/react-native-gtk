import {MenuButton} from '@react-native-gtk/gtk/menu-button';
import {OpenMenuIcon, ViewSortDescendingIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, Text, View} from 'react-native';

// Real GtkMenuButtons in a row from (24, 24), at its ends as in a header
// bar: one with a title, and the window's main menu, an icon, its right edge
// at x 776; between them, centered, one with an icon beside its title. The main menu has three sections: three items; a check mark and
// a submenu; and Log Out, with a disabled item. Below, what a person chose,
// from y 80.
export default function MenuButtons() {
  const [chosen, setChosen] = useState<string[]>([]);
  const [archived, setArchived] = useState(false);
  const choose = (label: string) => () => setChosen(current => [...current, label]);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <MenuButton title="Options" menu={[[{label: 'Rename', onSelect: choose('Rename')}]]} />
        <MenuButton
          title="Sort"
          icon={ViewSortDescendingIcon}
          menu={[[{label: 'Newest First', onSelect: choose('Newest First')}]]}
        />
        <MenuButton
          primary
          icon={OpenMenuIcon}
          accessibilityLabel="Main Menu"
          menu={[
            [
              {label: 'Preferences', onSelect: choose('Preferences')},
              {label: 'Keyboard Shortcuts', onSelect: choose('Keyboard Shortcuts')},
              {label: 'About Chats', onSelect: choose('About Chats')},
            ],
            [
              {
                label: 'Show Archived',
                checked: archived,
                onSelect: () => {
                  setArchived(value => !value);
                  choose('Show Archived')();
                },
              },
              {
                label: 'Sort By',
                submenu: [
                  [
                    {label: 'Name', onSelect: choose('Name')},
                    {label: 'Date', onSelect: choose('Date')},
                  ],
                ],
              },
            ],
            [
              {label: 'Log Out', onSelect: choose('Log Out')},
              {label: 'Unavailable', disabled: true, onSelect: choose('Unavailable')},
            ],
          ]}
        />
      </View>
      <Text style={styles.text}>Chosen: {chosen.length > 0 ? chosen.join(', ') : 'none'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 22, backgroundColor: PlatformColor('window-bg-color')},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  text: {fontSize: 15, color: PlatformColor('window-fg-color')},
});
