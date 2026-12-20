import {Button} from '@react-native-gtk/widgets';
import {Notification, type NotificationContent} from '@react-native-gtk/notifications';
import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

// The notifications package, a button each, centered at (50, 40), (50, 86),
// (50, 132), (50, 178), (50, 224), (50, 270), (50, 316) and (50, 362): Add,
// which shows chat-42; Replace, which shows chat-42 again, urgent; Add
// another, chat-7; Remove, which withdraws chat-42; Add loud, with a priority
// there is none of, which the portal refuses; Add with button, chat-42 with a
// "Mark as read" button, a "Reply" button that shows the window, and data, the
// chat's number; Add default button, with a button whose action is 'default',
// which the package refuses; and Listen, which listens for responses. Below
// them, from (24, 392), what each press answered, and each response, with its
// data, a line each, which it logs as "Notifications: <answer>".
export default function Notifications() {
  const [answers, setAnswers] = useState<string[]>([]);
  const answer = (line: string) => {
    console.log(`Notifications: ${line}`);
    setAnswers(current => [...current, line]);
  };
  const add = (name: string, id: string, notification: NotificationContent) =>
    Notification.add(id, notification).then(
      () => answer(`${name}: added`),
      (error: Error) => answer(`${name}: ${error.message}`),
    );
  return (
    <View style={styles.screen}>
      <View style={styles.buttons}>
        <Button
          title="Add"
          onPress={() => add('Add', 'chat-42', {title: 'Ada', body: 'Are we still on for lunch?'})}
        />
        <Button
          title="Replace"
          onPress={() =>
            add('Replace', 'chat-42', {title: 'Ada', body: 'Lunch is now!', priority: 'urgent'})
          }
        />
        <Button
          title="Add another"
          onPress={() => add('Add another', 'chat-7', {title: 'Grace', priority: 'low'})}
        />
        <Button
          title="Remove"
          onPress={() => {
            Notification.remove('chat-42');
            answer('Remove: removed');
          }}
        />
        <Button
          title="Add loud"
          onPress={() =>
            add('Add loud', 'loud', {
              title: 'Loud',
              priority: 'loud' as NotificationContent['priority'],
            })
          }
        />
        <Button
          title="Add with button"
          onPress={() =>
            add('Add with button', 'chat-42', {
              title: 'Ada',
              buttons: [
                {label: 'Mark as read', action: 'mark-read'},
                {label: 'Reply', action: 'reply', showsWindow: true},
              ],
              data: {chat: 42},
            })
          }
        />
        <Button
          title="Add default button"
          onPress={() =>
            add('Add default button', 'chat-42', {
              title: 'Ada',
              buttons: [{label: 'Open', action: 'default'}],
            })
          }
        />
        <Button
          title="Listen"
          onPress={() => {
            Notification.addResponseListener(({id, action, data}) =>
              answer(`Response: ${id} ${action} ${JSON.stringify(data)}`),
            );
            answer('Listen: listening');
          }}
        />
      </View>
      {answers.map((line, index) => (
        <Text key={index} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  buttons: {alignItems: 'flex-start', gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
