import {HeaderBar, ToggleButton, ToolbarView} from '@react-native-gtk/widgets';
import {
  LoupeIcon,
  SidebarLeftIcon,
  StarIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  ViewPinIcon,
} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, Text, View} from 'react-native';

// Real GtkToggleButtons: in the header bar, a sidebar toggle at the start,
// on, and a search toggle at the end, icons with tooltips, which the header
// bar makes flat; and in the content, in rows from (24, 71), with 12 between
// them: Bold, off, Ignored, which ignores its toggles, and Disabled, on; then
// flat Bold, Italic and Underline icons, Italic on, a pill with an icon, and a
// circular icon; and what's on. The search toggle is at (737, 22), Bold at
// (24, 71) to (90, 103), and Ignored at (103, 71) to (191, 103). Tab focuses
// the sidebar toggle first.
export default function ToggleButtons() {
  const [sidebar, setSidebar] = useState(true);
  const [search, setSearch] = useState(false);
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(true);
  const [underline, setUnderline] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [starred, setStarred] = useState(false);
  const on = Object.entries({sidebar, search, bold, italic, underline, pinned, starred})
    .filter(([, active]) => active)
    .map(([name]) => name);
  return (
    <ToolbarView
      topBar={
        <HeaderBar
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
      <View style={styles.screen}>
        <View style={styles.row}>
          <ToggleButton title="Bold" active={bold} onActiveChange={setBold} />
          <ToggleButton title="Ignored" active={false} onActiveChange={() => {}} />
          <ToggleButton title="Disabled" active disabled />
        </View>
        <View style={styles.row}>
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
          <ToggleButton
            title="Pin"
            icon={ViewPinIcon}
            shape="pill"
            active={pinned}
            onActiveChange={setPinned}
          />
          <ToggleButton
            icon={StarIcon}
            tooltip="Star"
            shape="circular"
            active={starred}
            onActiveChange={setStarred}
          />
        </View>
        <Text style={styles.text}>On: {on.join(', ') || 'none'}</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 12,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  text: {color: PlatformColor('window-fg-color')},
});
