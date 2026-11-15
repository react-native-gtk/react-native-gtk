import {Dialog, HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Dialogs. At (24, 24), a 160 by 40 button opens one 360 by 240, titled
// Settings, with a header bar, and at (24, 88) one that is as large as what
// it holds, a text and a Close button. The text below the buttons counts
// the presses in the dialogs, and their requests to close.
// Run with the Adwaita package.
export default function DialogScreen() {
  const [sized, setSized] = useState(false);
  const [fitted, setFitted] = useState(false);
  const [presses, setPresses] = useState(0);
  const [requests, setRequests] = useState(0);
  const [dismissed, setDismissed] = useState(0);
  return (
    <View style={styles.screen}>
      <Button label="Open sized" onPress={() => setSized(true)} />
      <Button label="Open fitted" onPress={() => setFitted(true)} />
      <Text style={styles.text}>
        Presses: {presses}, requests: {requests}, dismissed: {dismissed}
      </Text>
      <Dialog
        visible={sized}
        title="Settings"
        contentWidth={360}
        contentHeight={240}
        onRequestClose={() => {
          setRequests(count => count + 1);
          setSized(false);
        }}
        onDismiss={() => setDismissed(count => count + 1)}>
        <ToolbarView topBar={<HeaderBar />}>
          <View style={styles.content}>
            <Button label="Press" onPress={() => setPresses(count => count + 1)} />
            <Button label="Done" onPress={() => setSized(false)} />
          </View>
        </ToolbarView>
      </Dialog>
      <Dialog
        visible={fitted}
        title="Fitted"
        onRequestClose={() => setRequests(count => count + 1)}
        onDismiss={() => setDismissed(count => count + 1)}>
        <View style={styles.content}>
          <Text style={styles.text}>As large as what it holds</Text>
          <Button label="Close" onPress={() => setFitted(false)} />
        </View>
      </Dialog>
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
  content: {padding: 24, gap: 24, alignItems: 'flex-start'},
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
