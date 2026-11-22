import {BoxedList, SwitchRow, Text} from '@react-native-gtk/adwaita';
import {BellIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// A boxed list of switch rows, 360 wide from (24, 54), below a heading. The
// first, to (384, 108), with an icon before its title, follows what a person
// toggles it to; the second, to (384, 163), stays off, as its value does; the
// third, to (384, 218), is disabled, and on. Below them, how often the app
// heard of each toggle.
export default function SwitchRowScreen() {
  const [notify, setNotify] = useState(false);
  const [toggles, setToggles] = useState(0);
  const [ignored, setIgnored] = useState(0);
  return (
    <View style={styles.screen}>
      <View style={styles.section}>
        <Text variant="heading">Notifications</Text>
        <BoxedList>
          <SwitchRow
            title="Show Notifications"
            subtitle="Banners for new messages"
            prefix={<BellIcon />}
            value={notify}
            onValueChange={value => {
              setNotify(value);
              setToggles(toggles + 1);
            }}
          />
          <SwitchRow
            title="Message Previews"
            subtitle="Managed by your organization"
            value={false}
            onValueChange={() => setIgnored(ignored + 1)}
          />
          <SwitchRow title="Sounds" subtitle="Always on" value disabled />
        </BoxedList>
      </View>
      <Text>
        Notifications: {notify ? 'on' : 'off'}, toggled: {toggles}, ignored: {ignored}
      </Text>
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
