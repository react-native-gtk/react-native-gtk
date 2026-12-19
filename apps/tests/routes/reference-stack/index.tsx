import {ActionRow, BoxedList} from '@react-native-gtk/widgets';
import {ArrowMediumRightIcon} from '@react-native-gtk/icons';
import {router} from '@react-native-gtk/router';
import {ScrollView, StyleSheet} from 'react-native';

import {referenceNotes} from '../../support/reference';

export default function Notes() {
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <BoxedList style={styles.list}>
        {referenceNotes.map(note => (
          <ActionRow
            key={note.id}
            title={note.title}
            subtitle={note.preview}
            suffix={<ArrowMediumRightIcon />}
            onActivate={() => router.push(`/${note.id}`)}
          />
        ))}
      </BoxedList>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  list: {width: '100%', maxWidth: 520},
});
