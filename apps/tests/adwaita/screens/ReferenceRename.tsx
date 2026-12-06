import {
  ActionRow,
  BoxedList,
  Dialog,
  EntryRow,
  HeaderBar,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';

import {referenceNotes} from '../reference';

// The dialog the API reference shows on Dialog's page: notes, in a boxed list,
// with a Rename Note dialog over them, 360 by 140, centered: a header bar with
// Cancel and Rename, and an entry row with the note's title. Escape closes
// it. Run with the Adwaita package.
export default function ReferenceRenameScreen() {
  const [renaming, setRenaming] = useState(true);
  return (
    <ToolbarView topBar={<HeaderBar title="Notes" />}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <BoxedList>
            {referenceNotes.map(note => (
              <ActionRow key={note.id} title={note.title} subtitle={note.preview} />
            ))}
          </BoxedList>
        </View>
      </ScrollView>
      <Dialog
        title="Rename Note"
        contentWidth={360}
        contentHeight={140}
        visible={renaming}
        onRequestClose={() => setRenaming(false)}>
        <ToolbarView
          topBar={
            <HeaderBar
              showStartTitleButtons={false}
              showEndTitleButtons={false}
              start={<Button title="Cancel" />}
              end={<Button title="Rename" appearance="suggested" />}
            />
          }>
          <View style={styles.dialog}>
            <BoxedList>
              <EntryRow title="Title" value="Trip to Turin" />
            </BoxedList>
          </View>
        </ToolbarView>
      </Dialog>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {width: 480},
  dialog: {padding: 24},
});
