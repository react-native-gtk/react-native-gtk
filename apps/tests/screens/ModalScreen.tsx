import {useState} from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';

// Three buttons, 160 by 40, at (24, 24), (24, 80) and (24, 136), then the
// modals' events at (24, 192). Open modal shows a full-screen modal that
// slides up, with Close at (24, 24); Open dialog fades in a transparent
// modal, which dims the screen, with a 400 by 200 card at (200, 150) that
// has Close at (224, 286) and Confirm at (416, 286). The third button counts
// its presses, which a modal over it stops. A focused button has a blue
// border.
export default function ModalScreen() {
  const [fullScreen, setFullScreen] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [presses, setPresses] = useState(0);
  const [events, setEvents] = useState<string[]>([]);
  const log = (event: string) => setEvents(previous => [...previous, event]);
  return (
    <View style={styles.screen}>
      <Button label="Open modal" onPress={() => setFullScreen(true)} />
      <Button label="Open dialog" onPress={() => setDialog(true)} />
      <Button
        label={`Pressed ${presses} times`}
        onPress={() => setPresses(count => count + 1)}
      />
      <Text style={styles.text}>Events: {events.join(', ') || 'none'}</Text>

      <Modal
        visible={fullScreen}
        animationType="slide"
        onShow={() => log('show')}
        onDismiss={() => log('dismiss')}
        onRequestClose={() => {
          log('request close');
          setFullScreen(false);
        }}>
        <View style={styles.screen}>
          <Button label="Close" onPress={() => setFullScreen(false)} />
          <Text style={styles.text}>A full-screen modal</Text>
        </View>
      </Modal>

      <Modal
        visible={dialog}
        transparent
        animationType="fade"
        onShow={() => log('show')}
        onDismiss={() => log('dismiss')}
        onRequestClose={() => {
          log('request close');
          setDialog(false);
        }}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>A dialog over the screen</Text>
            <View style={[styles.cardButton, {left: 24}]}>
              <Button label="Close" onPress={() => setDialog(false)} />
            </View>
            <View style={[styles.cardButton, {left: 216}]}>
              <Button
                label="Confirm"
                onPress={() => {
                  log('confirm');
                  setDialog(false);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.button, focused && styles.focused]}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  text: {fontSize: 15, color: '#3d3846'},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#deddda',
    backgroundColor: '#deddda',
  },
  focused: {borderColor: '#1c71d8'},
  label: {fontSize: 15, color: '#3d3846'},
  backdrop: {flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)'},
  card: {
    position: 'absolute',
    left: 200,
    top: 150,
    width: 400,
    height: 200,
    padding: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  title: {fontSize: 17, fontWeight: 'bold', color: '#3d3846'},
  cardButton: {position: 'absolute', bottom: 24},
});
