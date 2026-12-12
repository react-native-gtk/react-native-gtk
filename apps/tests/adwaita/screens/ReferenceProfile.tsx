import {
  Avatar,
  BoxedList,
  EntryRow,
  HeaderBar,
  PasswordEntryRow,
  Text,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {ScrollView, StyleSheet, View} from 'react-native';

// The profile the API reference shows on Avatar's, BoxedList's, EntryRow's
// and HeaderBar's pages: a header bar titled Profile, with Cancel at its start
// and Save at its end, then, in a column 400 wide from x 200, an avatar 96
// across with Mira Sol's initials, centered at (400, 118), her name and a
// caption below it, and from y 241 a boxed list of her name, her email and
// her password. Run with the Adwaita package.
export default function ReferenceProfileScreen() {
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Profile"
          showEndTitleButtons={false}
          start={<Button title="Cancel" />}
          end={<Button title="Save" appearance="suggested" />}
        />
      }>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <View style={styles.person}>
            <Avatar size={96} text="Mira Sol" showInitials />
            <Text variant="title-2">Mira Sol</Text>
            <Text dimmed>Listening since 2019</Text>
          </View>
          <BoxedList>
            <EntryRow title="Name" value="Mira Sol" />
            <EntryRow title="Email" value="mira@example.com" />
            <PasswordEntryRow title="Password" value="blue-hours" />
          </BoxedList>
        </View>
      </ScrollView>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {width: 400, gap: 24},
  person: {alignItems: 'center', gap: 4},
});
