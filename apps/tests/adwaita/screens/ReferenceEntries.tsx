import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {Entry, PasswordEntry, SearchEntry} from '@react-native-gtk/gtk/components';
import {StyleSheet, View} from 'react-native';

// The sign-in the API reference shows on Entry's page: a header bar titled
// Sign In, then, in a column 320 wide from x 240, from y 70, a search entry
// with Odile in it, an entry for an email, with its placeholder, and a
// password entry, its text hidden, each with its label above it. Run with
// the Adwaita package.
export default function ReferenceEntriesScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Sign In" />}>
      <View style={styles.page}>
        <View style={styles.field}>
          <Text variant="heading">Search</Text>
          <SearchEntry value="Odile" placeholder="Search Artists" />
        </View>
        <View style={styles.field}>
          <Text variant="heading">Email</Text>
          <Entry placeholder="name@example.com" />
        </View>
        <View style={styles.field}>
          <Text variant="heading">Password</Text>
          <PasswordEntry value="blue-hours" />
        </View>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {alignSelf: 'center', width: 320, paddingTop: 24, gap: 18},
  field: {gap: 8},
});
