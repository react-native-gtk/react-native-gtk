import {Notification, type NotificationContent} from '@react-native-gtk/portals';
import {useState} from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';

// The portals package's notifications, a button each, centered at (50, 40),
// (50, 86), (50, 132), (50, 178) and (50, 224): Add, which shows chat-42;
// Replace, which shows chat-42 again, urgent; Add another, chat-7; Remove,
// which withdraws chat-42; and Add loud, with a priority there is none of,
// which the portal refuses. Below them, from (24, 254), what each press
// answered, a line each, which it logs as "Portals: <answer>".
export default function Portals() {
  const [answers, setAnswers] = useState<string[]>([]);
  const answer = (line: string) => {
    console.log(`Portals: ${line}`);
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
