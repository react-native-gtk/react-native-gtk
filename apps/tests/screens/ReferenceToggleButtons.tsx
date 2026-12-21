import {HeaderBar, Text, ToggleButton, ToolbarView} from '@react-native-gtk/widgets';
import {
  LoupeIcon,
  SidebarLeftIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextUnderlineIcon,
} from '@react-native-gtk/icons';
import {useState} from 'react';
import {StyleSheet, View} from 'react-native';

import {referenceNotes} from '../support/reference';

const note = referenceNotes[0];

// The note the API reference shows on ToggleButton's page: a header bar
// titled with the note's title, with a sidebar toggle at its start and a
// search toggle at its end, then, 24 from the window's sides, flat Bold,
// Italic and Underline toggles, Bold on, and the note's body, in bold.
export default function ReferenceToggleButtonsScreen() {
  const [sidebar, setSidebar] = useState(false);
  const [search, setSearch] = useState(false);
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(false);
  const [underline, setUnderline] = useState(false);
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title={note.title}
          start={
            <ToggleButton
              icon={SidebarLeftIcon}
              tooltip="Show Sidebar"
              active={sidebar}
              onActiveChange={setSidebar}
            />
          }
          end={
            <ToggleButton
              icon={LoupeIcon}
              tooltip="Search"
              active={search}
              onActiveChange={setSearch}
            />
          }
        />
      }>
      <View style={styles.content}>
        <View style={styles.formatting}>
          <ToggleButton
            icon={TextBoldIcon}
            tooltip="Bold"
            appearance="flat"
            active={bold}
            onActiveChange={setBold}
          />
          <ToggleButton
            icon={TextItalicIcon}
            tooltip="Italic"
            appearance="flat"
            active={italic}
            onActiveChange={setItalic}
          />
          <ToggleButton
            icon={TextUnderlineIcon}
            tooltip="Underline"
            appearance="flat"
            active={underline}
            onActiveChange={setUnderline}
          />
        </View>
        <Text style={[bold && styles.bold, italic && styles.italic, underline && styles.underline]}>
          {note.body}
        </Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 12},
  formatting: {flexDirection: 'row', gap: 6},
  bold: {fontWeight: 'bold'},
  italic: {fontStyle: 'italic'},
  underline: {textDecorationLine: 'underline'},
});
