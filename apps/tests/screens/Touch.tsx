import {Button} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Two buttons, 200 by 48, at (24, 24) and (24, 96). The second is under an
// overlay with pointerEvents="none", which presses go through. A Pressable,
// 40 by 40 at (300, 24), takes presses 20 outside its frame too (hitSlop).
// GTK's own Button, 200 wide at (300, 96), is under such an overlay too. At
// (300, 168), another is under a view with pointerEvents="box-none", which
// holds a third at (540, 168): presses go through the view, to the one under
// it, and to its own child.
//
// Below them, at (24, 168), a pressable paragraph in lines 28 high: a nested
// pressable Text on the first line and on the second, and the paragraph's own
// text on the third. Each counts its presses, shown at (24, 276), with the
// small Pressable's, and GTK's Buttons' below them.
export default function Touch() {
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
  const [slopped, setSlopped] = useState(0);
  const [gtkPresses, setGtkPresses] = useState<Record<string, number>>({});
  const pressGtk = (name: string) =>
    setGtkPresses(current => ({...current, [name]: (current[name] ?? 0) + 1}));
  const [textPresses, setTextPresses] = useState<Record<string, number>>({});
  const pressText = (name: string) =>
    setTextPresses(current => ({...current, [name]: (current[name] ?? 0) + 1}));
  return (
    <View style={styles.screen}>
      <Pressable
        onPress={() => setFirst(count => count + 1)}
        style={({pressed}) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label}>Pressed {first} times</Text>
      </Pressable>
      <View>
        <Pressable
          onPress={() => setSecond(count => count + 1)}
          style={({pressed}) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.label}>Under overlay: {second}</Text>
        </Pressable>
        <View pointerEvents="none" style={styles.overlay} />
      </View>
      <View style={styles.none}>
        <Button title="Under none" onPress={() => pressGtk('none')} style={styles.gtkButton} />
        <View pointerEvents="none" style={styles.overlay} />
      </View>
      <View style={styles.boxNone}>
        <Button title="Under box-none" onPress={() => pressGtk('under')} style={styles.gtkButton} />
        <View pointerEvents="box-none" style={styles.overlay}>
          <Button
            title="In box-none"
            onPress={() => pressGtk('in')}
            style={[styles.gtkButton, styles.inBoxNone]}
          />
        </View>
      </View>
      <Pressable hitSlop={20} onPress={() => setSlopped(count => count + 1)} style={styles.small} />
      <Text style={styles.paragraph} onPress={() => pressText('paragraph')}>
        <Text style={styles.link} onPress={() => pressText('first')}>
          First link
        </Text>
        {'\n'}
        <Text style={styles.link} onPress={() => pressText('second')}>
          Second link
        </Text>
        {'\n'}Plain text
      </Text>
      <Text style={styles.body}>
        First link: {textPresses.first ?? 0}, second link: {textPresses.second ?? 0}, paragraph:{' '}
        {textPresses.paragraph ?? 0}, small: {slopped}
      </Text>
      <Text style={styles.body}>
        Under none: {gtkPresses.none ?? 0}, under box-none: {gtkPresses.under ?? 0}, in box-none:{' '}
        {gtkPresses.in ?? 0}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 24, alignItems: 'flex-start'},
  button: {
    width: 200,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#3584e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {backgroundColor: '#1a5fb4'},
  label: {fontSize: 15, fontWeight: '600', color: '#ffffff'},
  overlay: {
    position: 'absolute',
    left: -8,
    top: -8,
    right: -8,
    bottom: -8,
    borderRadius: 12,
    backgroundColor: '#e01b2440',
  },
  none: {position: 'absolute', left: 300, top: 96},
  boxNone: {position: 'absolute', left: 300, top: 168, width: 440},
  gtkButton: {width: 200},
  inBoxNone: {position: 'absolute', left: 248, top: 8},
  small: {
    position: 'absolute',
    left: 300,
    top: 24,
    width: 40,
    height: 40,
    backgroundColor: '#99c1f1',
  },
  paragraph: {fontSize: 17, lineHeight: 28, color: '#3d3846'},
  link: {color: '#1c71d8', textDecorationLine: 'underline'},
  body: {fontSize: 15, color: '#3d3846'},
});
