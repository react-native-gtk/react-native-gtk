import {Button as GtkButton} from '@react-native-gtk/gtk/components';
import {HeartIcon, MailSendIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {Button, PlatformColor, StyleSheet, Text, View} from 'react-native';

// Real GtkButtons, in rows from (24, 24), with 12 between them: React Native's
// Button, disabled and colored; then the theme's styles; then with an icon, an
// icon alone, disabled, a pill with an appearance, and circular buttons, one
// with an appearance; and what the first two have counted. With libadwaita,
// "Press me" is at (24, 24) to (124, 58), "Colored" at (245, 24) to (336, 58),
// and "Plain" at (24, 75) to (94, 109); without it, "Colored" is at (242, 24)
// to (331, 58).
export default function Buttons() {
  const [presses, setPresses] = useState(0);
  const [plain, setPlain] = useState(0);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <Button title="Press me" onPress={() => setPresses(n => n + 1)} />
        <Button title="Disabled" disabled onPress={() => {}} />
        <Button title="Colored" color="#26a269" onPress={() => {}} />
      </View>
      <View style={styles.row}>
        <GtkButton title="Plain" onPress={() => setPlain(n => n + 1)} />
        <GtkButton title="Suggested" appearance="suggested" />
        <GtkButton title="Destructive" appearance="destructive" />
        <GtkButton title="Flat" appearance="flat" />
        <GtkButton title="Pill" shape="pill" />
      </View>
      <View style={styles.row}>
        <GtkButton title="With an icon" icon={HeartIcon} />
        <GtkButton icon={HeartIcon} accessibilityLabel="Favorite" appearance="flat" />
        <GtkButton title="Disabled" appearance="suggested" disabled />
        <GtkButton title="Suggested pill" appearance="suggested" shape="pill" />
        <GtkButton icon={HeartIcon} accessibilityLabel="Like" shape="circular" />
        <GtkButton
          icon={MailSendIcon}
          accessibilityLabel="Send"
          appearance="suggested"
          shape="circular"
        />
      </View>
      <Text style={styles.text}>
        Pressed {presses} and {plain}
      </Text>
    </View>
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
