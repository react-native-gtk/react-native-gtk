import {
  ActionRow,
  BoxedList,
  HeaderBar,
  ToastOverlay,
  type ToastOverlayHandle,
  ToolbarView,
} from '@react-native-gtk/widgets';
import {useEffect, useRef} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';

import {referenceNotes} from '../reference';

// The toast the API reference shows on ToastOverlay's page: notes, in a boxed
// list, the first of them deleted, with a toast at the bottom of the window
// that says so, with an Undo button. Run with the widgets package.
export default function ReferenceToastScreen() {
  const toastOverlay = useRef<ToastOverlayHandle>(null);
  const [deleted, ...notes] = referenceNotes;
  useEffect(() => {
    toastOverlay.current?.addToast({
      title: `“${deleted.title}” deleted`,
      buttonLabel: 'Undo',
      timeout: 0,
    });
  }, [deleted]);
  return (
    <ToastOverlay ref={toastOverlay}>
      <ToolbarView topBar={<HeaderBar title="Notes" />}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.page}>
            <BoxedList>
              {notes.map(note => (
                <ActionRow key={note.id} title={note.title} subtitle={note.preview} />
              ))}
            </BoxedList>
          </View>
        </ScrollView>
      </ToolbarView>
    </ToastOverlay>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {width: 480},
});
