import {
  type Toast,
  type ToastOptions,
  ToastOverlay,
  useToastOverlay,
} from '@react-native-gtk/widgets';
import {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Toasts, over the whole window. Each 160 by 40 button, in a column from
// (24, 24), 64 apart, adds toasts, which stay until dismissed unless they
// say otherwise: Delete, "Note deleted" with an Undo button; Queue, "First"
// then "Second"; Urgent, "Connection lost" at high priority; Brief, "Copied"
// for a second; Dismiss dismisses the last toast added. The text below them,
// at (24, 344), counts the presses of Undo and the toasts dismissed.
// Run with the widgets package.
export default function ToastOverlayScreen() {
  return (
    <ToastOverlay>
      <Toasts />
    </ToastOverlay>
  );
}

function Toasts() {
  const toastOverlay = useToastOverlay();
  const last = useRef<Toast | null>(null);
  const [undone, setUndone] = useState(0);
  const [dismissed, setDismissed] = useState(0);
  const onDismiss = () => setDismissed(count => count + 1);
  const add = (toast: ToastOptions) => {
    last.current = toastOverlay.addToast({timeout: 0, onDismiss, ...toast});
  };
  return (
    <View style={styles.screen}>
      <Button
        label="Delete"
        onPress={() =>
          add({
            title: 'Note deleted',
            buttonLabel: 'Undo',
            onButtonPress: () => setUndone(count => count + 1),
          })
        }
      />
      <Button
        label="Queue"
        onPress={() => {
          add({title: 'First'});
          add({title: 'Second'});
        }}
      />
      <Button label="Urgent" onPress={() => add({title: 'Connection lost', priority: 'high'})} />
      <Button label="Brief" onPress={() => add({title: 'Copied', timeout: 1})} />
      <Button label="Dismiss" onPress={() => last.current?.dismiss()} />
      <Text style={styles.text}>
        Undone: {undone}, dismissed: {dismissed}
      </Text>
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 24, alignItems: 'flex-start'},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
