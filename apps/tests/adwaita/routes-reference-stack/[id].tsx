import {BoxedList, SwitchRow, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {StarIcon} from '@react-native-gtk/icons';
import {Stack, useLocalSearchParams} from '@react-native-gtk/router';
import {ScrollView, StyleSheet, View} from 'react-native';

import {referenceNotes} from '../reference';

export default function Note() {
  const {id} = useLocalSearchParams<{id: string}>();
  const note = referenceNotes.find(each => each.id === id) ?? referenceNotes[0];
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Stack.Screen
          options={{
            title: note.title,
            headerRight: () => (
              <Button icon={StarIcon} appearance="flat" accessibilityLabel="Star" />
            ),
          }}
        />
        <View style={styles.heading}>
          <Text variant="title-1">{note.title}</Text>
          <Text dimmed>{note.edited}</Text>
        </View>
        <Text>{note.body}</Text>
        <Text variant="heading">To Do</Text>
        <BoxedList>
          {note.tasks.map(task => (
            <SwitchRow key={task.title} title={task.title} value={task.done} />
          ))}
        </BoxedList>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {gap: 12, width: '100%', maxWidth: 520},
  heading: {gap: 4, marginBottom: 6},
});
