import {ContextMenu} from '@react-native-gtk/gtk/context-menu';
import {MenuButton} from '@react-native-gtk/gtk/menu-button';
import {Shortcuts} from '@react-native-gtk/gtk/shortcuts';
import {useState} from 'react';
import {Button, Modal, StyleSheet, Text, TextInput, View} from 'react-native';

// Keyboard shortcuts. The screen's own, anywhere in the window: Ctrl+N. An
// editor, a text input 240 by 40 at (24, 24), in a view whose Ctrl+Return
// works only while the focus is in it. A MenuButton, Options, at (24, 88),
// whose Archive item has Ctrl+E. A context menu's view, 240 by 40 at
// (24, 152), focusable, whose Delete item has Delete, while the focus is in
// it. A button, Open Modal, at (24, 216), whose Modal has Ctrl+S, and closes
// on Escape: the screen's shortcuts do nothing under it. What the shortcuts
// did, from y 280.
export default function ShortcutsScreen() {
  const [done, setDone] = useState<string[]>([]);
  const did = (what: string) => () => setDone(current => [...current, what]);
  const [modal, setModal] = useState(false);
  return (
    <Shortcuts style={styles.screen} shortcuts={{'<Control>n': did('New')}}>
      <Shortcuts scope="view" shortcuts={{'<Control>Return': did('Sent')}}>
        <TextInput style={styles.editor} placeholder="Message" />
      </Shortcuts>
      <View style={styles.row}>
        <MenuButton
          title="Options"
          menu={[[{label: 'Archive', shortcut: '<Control>e', onSelect: did('Archived')}]]}
        />
      </View>
      <ContextMenu menu={[[{label: 'Delete', shortcut: 'Delete', onSelect: did('Deleted')}]]}>
        <View focusable style={styles.message}>
          <Text style={styles.text}>A message</Text>
        </View>
      </ContextMenu>
      <View style={styles.row}>
        <Button title="Open Modal" onPress={() => setModal(true)} />
      </View>
      <Modal visible={modal} onRequestClose={() => setModal(false)}>
        <Shortcuts style={styles.modal} shortcuts={{'<Control>s': did('Saved')}}>
          <Text style={styles.text}>A modal</Text>
        </Shortcuts>
      </Modal>
      <Text style={styles.text}>Done: {done.join(', ')}</Text>
    </Shortcuts>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 24, backgroundColor: '#ffffff', alignItems: 'flex-start'},
  editor: {width: 240, height: 40},
  row: {flexDirection: 'row', height: 40, alignItems: 'center'},
  modal: {flex: 1, padding: 24, backgroundColor: '#ffffff'},
  message: {width: 240, height: 40, justifyContent: 'center'},
  text: {fontSize: 15, color: '#3d3846'},
});
