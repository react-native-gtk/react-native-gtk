import {BoxedList, EntryRow, PasswordEntryRow, Text} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// Boxed lists, 360 wide from (24, 24), each below a heading, as GNOME's apps
// head them. The first has an entry row JavaScript controls, at (24, 54) to
// (384, 108), and a password entry row, from (24, 109) to (384, 163), whose peek
// button is at (353, 136). Once the password has 4 characters, a Code row shows
// between them, above the focused row, which moves down to (24, 164) to (384,
// 218). Below it, what they have and what was submitted, then a list with a row
// with text of its own and one not editable, with a label of its own.
export default function BoxedListScreen() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState('');
  return (
    <View style={styles.screen}>
      <View style={styles.section}>
        <Text variant="heading">Sign In</Text>
        <BoxedList>
          <EntryRow
            title="Phone Number"
            value={phone}
            onChangeText={setPhone}
            inputMode="tel"
            onSubmitEditing={event => setSubmitted(event.nativeEvent.text)}
          />
          {password.length >= 4 && <EntryRow title="Code" inputMode="numeric" />}
          <PasswordEntryRow title="Password" value={password} onChangeText={setPassword} />
        </BoxedList>
      </View>
      <Text>
        Phone: {phone}, password: {password}, submitted: {submitted}
      </Text>
      <View style={styles.section}>
        <Text variant="heading">Server</Text>
        <BoxedList>
          <EntryRow title="Name" defaultValue="Its own text" />
          <EntryRow
            title="Address"
            defaultValue="Not editable"
            editable={false}
            accessibilityLabel="Server address"
          />
        </BoxedList>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 18,
    width: 408,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  section: {gap: 12},
});
