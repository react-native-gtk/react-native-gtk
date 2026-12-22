import {Shortcuts} from '@react-native-gtk/gtk';
import {
  Button,
  Entry,
  HeaderBar,
  NavigationPage,
  NavigationView,
  SearchBar,
  StatusPage,
  ToggleButton,
  ToolbarView,
} from '@react-native-gtk/widgets';
import {LoupeIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, Text, View} from 'react-native';

const CONTACTS = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Margaret Hamilton'];

// A real GtkSearchBar, under a header bar, in the first page of a navigation
// view: the header bar's search toggle, at (737, 22), shows it, as Ctrl+F
// does, and it shows the contacts whose names have what's searched, or a
// status page, No Results. Below the bar, while it's hidden: a Note entry,
// from (24, 71) to (323, 103), whose typing starts no search, and Add
// Contact, from (336, 71) to (459, 103); then whether it's searching, and
// what; then the contacts, flat buttons from (24, 145), 46 apart, Ada
// Lovelace's middle at (89, 161), each of which opens a page of its own,
// where typing starts no search either.
export default function SearchBars() {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const found = CONTACTS.filter(name => name.toLowerCase().includes(query.toLowerCase()));
  return (
    <Shortcuts shortcuts={{'<Control>f': () => setSearching(true)}} style={styles.fill}>
      <NavigationView>
        <NavigationPage key="contacts" title="Contacts">
          <ToolbarView
            topBar={
              <>
                <HeaderBar
                  end={
                    <ToggleButton
                      icon={LoupeIcon}
                      tooltip="Search"
                      active={searching}
                      onActiveChange={setSearching}
                    />
                  }
                />
                <SearchBar
                  searchMode={searching}
                  onSearchModeChange={setSearching}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search Contacts"
                />
              </>
            }>
            <View style={styles.screen}>
              <View style={styles.row}>
                <Entry
                  value={note}
                  onChangeText={setNote}
                  placeholder="Note"
                  style={styles.entry}
                />
                <Button title="Add Contact" />
              </View>
              <Text style={styles.text}>
                Searching: {searching ? 'yes' : 'no'}, for: {query || 'nothing'}
              </Text>
              {found.length > 0 ? (
                found.map(name => (
                  <Button
                    key={name}
                    title={name}
                    appearance="flat"
                    onPress={() => setOpened(name)}
                    style={styles.contact}
                  />
                ))
              ) : (
                <StatusPage icon={LoupeIcon} title="No Results" style={styles.fill} />
              )}
            </View>
          </ToolbarView>
        </NavigationPage>
        {opened != null && (
          <NavigationPage key="contact" title={opened} onPopped={() => setOpened(null)}>
            <ToolbarView topBar={<HeaderBar />}>
              <View style={styles.screen} />
            </ToolbarView>
          </NavigationPage>
        )}
      </NavigationView>
    </Shortcuts>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  screen: {
    flex: 1,
    padding: 24,
    gap: 12,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  entry: {width: 300},
  contact: {alignSelf: 'flex-start'},
  text: {color: PlatformColor('window-fg-color')},
});
