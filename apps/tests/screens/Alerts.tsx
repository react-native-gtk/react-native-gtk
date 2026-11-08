import {useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, View} from 'react-native';

// Show alert, 160 by 40 at (24, 24), opens an alert with Cancel, Keep and
// Delete; the text at y 80 shows the button chosen.
export default function Alerts() {
  const [choice, setChoice] = useState('none');
  const showAlert = () =>
    Alert.alert('Delete the draft?', 'Its text will be lost.', [
      {text: 'Cancel', style: 'cancel', onPress: () => setChoice('Cancel')},
      {text: 'Keep', onPress: () => setChoice('Keep')},
      {
        text: 'Delete',
        style: 'destructive',
        isPreferred: true,
        onPress: () => setChoice('Delete'),
      },
    ]);
  return (
    <View style={styles.screen}>
      <Pressable onPress={showAlert} style={styles.button}>
        <Text style={styles.buttonLabel}>Show alert</Text>
      </Pressable>
      <Text style={styles.text}>Chosen: {choice}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16, alignItems: 'flex-start'},
  text: {fontSize: 15, color: '#3d3846'},
  button: {
    width: 160,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 15, fontWeight: 'bold', color: '#ffffff'},
});
