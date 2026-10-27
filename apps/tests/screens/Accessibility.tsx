import {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

const SERVER = 'http://127.0.0.1:47613';

// What assistive technologies read, in two columns of rows 40 high: the left
// one at x 24, the right one at x 400, both from y 24.
//
// Left: a Save button, 160 by 32 at (24, 24), which counts its presses in a
// live region below it; a heading; a checkbox, 160 by 32 at (24, 144), that
// toggles; an accessible group of two texts; a volume control with a value
// and actions; an image with alt text; and a view and a text input hidden
// from assistive technologies.
//
// Right: a text input labeled by the text above it, a switch with a label, a
// disabled button with a hint, a toggle button, a view that is not important
// for accessibility, whose text still is, an Announce button, 160 by 32 at
// (400, 264), the desktop's settings as AccessibilityInfo reports them, and a
// text that becomes a link once Save is pressed.
export default function Accessibility() {
  const [presses, setPresses] = useState(0);
  const [notifications, setNotifications] = useState(false);
  const [volume, setVolume] = useState(3);
  const [settings, setSettings] = useState('');
  useEffect(() => {
    Promise.all([
      AccessibilityInfo.isReduceMotionEnabled(),
      AccessibilityInfo.isScreenReaderEnabled(),
      AccessibilityInfo.isBoldTextEnabled(),
    ]).then(([reduceMotion, screenReader, boldText]) => {
      const onOff = (value: boolean) => (value ? 'on' : 'off');
      setSettings(
        `Reduce motion ${onOff(reduceMotion)}, screen reader ` +
          `${onOff(screenReader)}, bold text ${onOff(boldText)}`,
      );
    });
  }, []);
  return (
    <View style={styles.screen}>
      <View style={styles.column}>
        <Pressable
          role="button"
          style={styles.button}
          onPress={() => setPresses(count => count + 1)}>
          <Text>Save</Text>
        </Pressable>
        <Text style={styles.row} accessibilityLiveRegion="polite">
          {`Pressed ${presses} ${presses === 1 ? 'time' : 'times'}`}
        </Text>
        <Text style={styles.row} role="heading">
          Settings
        </Text>
        <Pressable
          role="checkbox"
          aria-checked={notifications}
          style={styles.button}
          onPress={() => setNotifications(value => !value)}>
          <Text>Notifications</Text>
        </Pressable>
        <View style={styles.row} accessible>
          <Text>Battery</Text>
          <Text>80%</Text>
        </View>
        <View
          style={styles.row}
          role="slider"
          accessible
          aria-label="Volume"
          aria-valuemin={0}
          aria-valuemax={10}
          aria-valuenow={volume}
          accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
          onAccessibilityAction={event => {
            const change = event.nativeEvent.actionName === 'increment' ? 1 : -1;
            setVolume(value => Math.min(10, Math.max(0, value + change)));
          }}>
          <Text>{`Volume ${volume}`}</Text>
        </View>
        <Image
          style={styles.image}
          source={{uri: `${SERVER}/icon.png`}}
          alt="Application icon"
        />
        <View style={styles.row} aria-hidden>
          <Text>Hidden from assistive technologies</Text>
        </View>
        <TextInput style={styles.input} placeholder="Hidden" aria-hidden />
      </View>
      <View style={[styles.column, styles.right]}>
        <Text style={styles.row} nativeID="name-label">
          Your name
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Name"
          aria-labelledby="name-label"
        />
        <View style={styles.row}>
          <Switch accessibilityLabel="Wi-Fi" value={true} />
        </View>
        <Pressable
          role="button"
          disabled
          accessibilityHint="Removes every file"
          style={styles.button}>
          <Text>Delete</Text>
        </Pressable>
        <Pressable
          accessibilityRole="togglebutton"
          accessibilityState={{checked: true}}
          style={styles.button}>
          <Text>Bold</Text>
        </Pressable>
        <View style={styles.row} importantForAccessibility="no">
          <Text>Only the text counts</Text>
        </View>
        <Pressable
          role="button"
          style={styles.button}
          onPress={() =>
            AccessibilityInfo.announceForAccessibility('Saved to disk')
          }>
          <Text>Announce</Text>
        </Pressable>
        <Text style={styles.row}>{settings}</Text>
        <Text style={styles.row} role={presses > 0 ? 'link' : undefined}>
          Help
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flexDirection: 'row', padding: 24},
  column: {width: 352, gap: 8},
  right: {marginLeft: 24},
  row: {height: 32, flexDirection: 'row', gap: 8, alignItems: 'center'},
  button: {
    width: 160,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  image: {width: 32, height: 32},
  input: {
    height: 32,
    borderWidth: 1,
    borderColor: '#9a9996',
    borderRadius: 6,
    paddingHorizontal: 8,
  },
});
