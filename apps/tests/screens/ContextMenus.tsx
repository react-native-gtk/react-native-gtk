import {ContextMenu} from '@react-native-gtk/gtk/context-menu';
import {useState} from 'react';
import {PlatformColor, Pressable, StyleSheet, Text, View} from 'react-native';

// Two messages of a chat, each a ContextMenu: someone else's, at (24, 24),
// 320 by 64, whose menu has Reply and Copy, then a Forward To submenu, then a
// disabled Delete; and the person's own, at (456, 112), 320 by 64, a focusable
// Pressable that counts its presses, whose menu has Reply, Copy and Edit, then
// Delete. Below, from y 208, what a person chose, then the presses.
export default function ContextMenus() {
  const [chosen, setChosen] = useState<string[]>([]);
  const [presses, setPresses] = useState(0);
  const choose = (label: string) => () => setChosen(current => [...current, label]);
  return (
    <View style={styles.screen}>
      <ContextMenu
        style={[styles.message, styles.received]}
        menu={[
          [
            {label: 'Reply', onSelect: choose('Reply to received')},
            {label: 'Copy', onSelect: choose('Copy received')},
          ],
          [
            {
              label: 'Forward To',
              submenu: [
                [
                  {label: 'Alice', onSelect: choose('Forward to Alice')},
                  {label: 'Bob', onSelect: choose('Forward to Bob')},
                ],
              ],
            },
          ],
          [{label: 'Delete', disabled: true, onSelect: choose('Delete received')}],
        ]}>
        <Text style={styles.receivedText}>Are we still on for tomorrow?</Text>
      </ContextMenu>
      <ContextMenu
        style={[styles.message, styles.sent]}
        menu={[
          [
            {label: 'Reply', onSelect: choose('Reply to sent')},
            {label: 'Copy', onSelect: choose('Copy sent')},
            {label: 'Edit', onSelect: choose('Edit sent')},
          ],
          [{label: 'Delete', onSelect: choose('Delete sent')}],
        ]}>
        <Pressable style={styles.pressable} onPress={() => setPresses(count => count + 1)}>
          <Text style={styles.sentText}>Yes, at noon!</Text>
        </Pressable>
      </ContextMenu>
      <View style={styles.status}>
        <Text style={styles.text}>Chosen: {chosen.length > 0 ? chosen.join(', ') : 'none'}</Text>
        <Text style={styles.text}>Presses: {presses}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: PlatformColor('window-bg-color')},
  message: {
    position: 'absolute',
    width: 320,
    height: 64,
    borderRadius: 12,
    overflow: 'hidden',
  },
  received: {left: 24, top: 24, padding: 12, backgroundColor: PlatformColor('view-bg-color')},
  sent: {left: 456, top: 112, backgroundColor: PlatformColor('accent-bg-color')},
  pressable: {flex: 1, padding: 12},
  status: {position: 'absolute', left: 24, top: 208, gap: 8},
  text: {fontSize: 15, color: PlatformColor('window-fg-color')},
  receivedText: {fontSize: 15, color: PlatformColor('view-fg-color')},
  sentText: {fontSize: 15, color: PlatformColor('accent-fg-color')},
});
