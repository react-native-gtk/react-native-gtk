import {Button} from '@react-native-gtk/gtk/components';
import {HeartIcon, MailSendIcon} from '@react-native-gtk/icons';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Tooltips, in two rows from (24, 24), with 12 between them. Icon buttons, 36
// by 34, at (24, 24), (72, 24) and (120, 24): the first with a label and a
// hint, which its tooltip leaves as they are, the second with a label, which
// its tooltip describes, and the third named by its tooltip alone. Then a
// plain view, with only its tooltip and a colored view filling it, and a
// Pressable, 96 by 96, at (24, 70) and (132, 70). A tooltip opens centered
// below the pointer.
export default function Tooltips() {
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <Button
          icon={MailSendIcon}
          accessibilityLabel="Send"
          accessibilityHint="Sends the message now"
          tooltip="Send the message"
          appearance="suggested"
        />
        <Button icon={HeartIcon} accessibilityLabel="Like" tooltip="Like the message" />
        <Button icon={HeartIcon} tooltip="Add to favorites" />
      </View>
      <View style={styles.row}>
        <View tooltip="A plain view" style={styles.box}>
          <View style={[styles.fill, styles.plain]} />
        </View>
        <Pressable
          tooltip="Opens nothing"
          accessibilityRole="button"
          onPress={() => {}}
          style={[styles.box, styles.pressable]}>
          <Text style={styles.label}>Press</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  row: {flexDirection: 'row', gap: 12, alignItems: 'center'},
  box: {width: 96, height: 96, borderRadius: 12, justifyContent: 'center', alignItems: 'center'},
  fill: {alignSelf: 'stretch', flex: 1, borderRadius: 12},
  plain: {backgroundColor: '#99c1f1'},
  pressable: {backgroundColor: '#8ff0a4'},
  label: {fontSize: 15, color: '#241f31'},
});
