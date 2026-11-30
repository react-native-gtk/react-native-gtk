import {ActionRow, BoxedList, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {ArrowMediumRightIcon, BellIcon, PhoneIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// A boxed list of action rows, 360 wide from (24, 24), below a heading. The
// first, from (24, 54) to (384, 108), has an icon before its title and a
// button after it, at (333, 81); the second, from (24, 109) to (384, 163), is
// activatable, with text Pango markup would read, and an arrow after its
// title, before which it shows "Muted" while it is on; the third, to (384,
// 231), has a subtitle that wraps. Below it, under another heading, a list
// from (24, 279) to (384, 388) of two rows in the property style, which show
// their subtitle as their value, then what the first rows did.
export default function ActionRowScreen() {
  const [copied, setCopied] = useState(0);
  const [activated, setActivated] = useState(0);
  const muted = activated % 2 === 1;
  return (
    <View style={styles.screen}>
      <View style={styles.section}>
        <Text variant="heading">Account</Text>
        <BoxedList>
          <ActionRow
            title="Phone Number"
            subtitle="+1 555 0123"
            prefix={<PhoneIcon />}
            suffix={<Button title="Copy" appearance="flat" onPress={() => setCopied(copied + 1)} />}
          />
          <ActionRow
            title="Mute Chats & Groups"
            subtitle="<b>Silences</b> new messages"
            prefix={<BellIcon />}
            suffix={
              <>
                {muted && <Text dimmed>Muted</Text>}
                <ArrowMediumRightIcon />
              </>
            }
            onActivate={() => setActivated(activated + 1)}
          />
          <ActionRow
            title="Privacy"
            subtitle="Who sees your phone number, when you were last seen, and who can add you to groups"
          />
        </BoxedList>
      </View>
      <View style={styles.section}>
        <Text variant="heading">Device</Text>
        <BoxedList>
          <ActionRow appearance="property" title="Model" subtitle="ThinkPad X1 Carbon" />
          <ActionRow appearance="property" title="Operating System" subtitle="Fedora Linux 45" />
        </BoxedList>
      </View>
      <Text>
        Copied: {copied}, activated: {activated}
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
