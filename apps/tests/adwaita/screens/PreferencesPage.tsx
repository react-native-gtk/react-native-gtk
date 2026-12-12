import {
  ActionRow,
  EntryRow,
  PreferencesGroup,
  PreferencesPage,
  SwitchRow,
  Text,
  ToggleGroup,
} from '@react-native-gtk/adwaita';
import {Button, ListBoxRow} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {StyleSheet} from 'react-native';

// A preferences page, which fills the window, with its description, then its
// groups in a column from x 116 to 684. Account has an Add Email button at its
// header's end, from (578, 74) to (684, 107), which adds an email row each
// time, after the others, and rows from y 126: Name, to y 180, then Nickname,
// an entry row to y 235. Once the nickname has 4 characters, a Handle row
// shows above it, which moves down a row. Behavior has a switch row, Dark
// Style, from y 299 to 353, and a ListBoxRow of the app's own, to y 399, then,
// in its footer, at y 420, what the app heard. Style has only its footer, a
// toggle group at y 510, whose Light is at x 400.
export default function PreferencesPageScreen() {
  const [nickname, setNickname] = useState('');
  const [emails, setEmails] = useState(0);
  const [activated, setActivated] = useState(0);
  const [dark, setDark] = useState(false);
  const [style, setStyle] = useState('system');
  return (
    <PreferencesPage description="Settings for this device">
      <PreferencesGroup
        title="Account"
        description="Who others see"
        headerSuffix={<Button title="Add Email" onPress={() => setEmails(emails + 1)} />}>
        <ActionRow title="Name" subtitle="Ada Lovelace" appearance="property" />
        {Array.from({length: emails}, (_, index) => (
          <ActionRow key={index} title={`Email ${index + 1}`} subtitle="ada@example.org" />
        ))}
        {nickname.length >= 4 && <ActionRow title="Handle" subtitle={`@${nickname}`} />}
        <EntryRow title="Nickname" value={nickname} onChangeText={setNickname} />
      </PreferencesGroup>
      <PreferencesGroup
        title="Behavior"
        footer={
          <Text style={styles.footer}>
            Activated: {activated}, dark: {String(dark)}, style: {style}
          </Text>
        }>
        <SwitchRow title="Dark Style" value={dark} onValueChange={setDark} />
        <ListBoxRow style={styles.row} onActivate={() => setActivated(activated + 1)}>
          <Text>A Row of Its Own</Text>
        </ListBoxRow>
      </PreferencesGroup>
      <PreferencesGroup
        title="Style"
        footer={
          <ToggleGroup
            homogeneous
            active={style}
            onActiveChange={setStyle}
            toggles={[
              {name: 'system', label: 'Follow System'},
              {name: 'light', label: 'Light'},
              {name: 'dark', label: 'Dark'},
            ]}
          />
        }
      />
    </PreferencesPage>
  );
}

const styles = StyleSheet.create({
  row: {padding: 12},
  footer: {paddingTop: 12},
});
