import {useRef, useState, type ComponentRef} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyDownEvent,
  type KeyUpEvent,
} from 'react-native';

// Key events, and ref.focus() and ref.blur() on views. Outer, 160 by 96 at
// (24, 24), is focusable, with a focusable child, Inner, 48 by 48 in its
// bottom right corner, whose key events bubble to Outer, which lists them. A
// text input, 200 by 40 at (208, 24), lists its own. Buttons that take no
// focus, 160 by 40 at y 144: Focus Outer at x 24, Focus Inner at x 208, and
// Blur Outer at x 392, which blurs Outer only while it has the focus itself,
// not Inner. The events are listed from y 208, a key held only
// once as it repeats.
export default function KeyEvents() {
  const [events, setEvents] = useState<string[]>([]);
  const outer = useRef<ComponentRef<typeof View>>(null);
  const inner = useRef<ComponentRef<typeof View>>(null);
  const log = (name: string) => {
    const add = (type: string) => (event: KeyDownEvent | KeyUpEvent) => {
      const {key, code, altKey, ctrlKey, metaKey, shiftKey, repeat} = event.nativeEvent;
      const target = event.target === inner.current ? 'Inner' : name;
      const modifiers = [
        ctrlKey && 'ctrl',
        shiftKey && 'shift',
        altKey && 'alt',
        metaKey && 'meta',
        repeat === true && 'repeat',
      ].filter(Boolean);
      const line = `${target} ${type} "${key}" ${code}${modifiers.length > 0 ? `, ${modifiers.join(', ')}` : ''}`;
      setEvents(current =>
        repeat === true && current.at(-1) === line ? current : [...current, line],
      );
    };
    return {onKeyDown: add('down'), onKeyUp: add('up')};
  };
  const button = (label: string, left: number, onPress: () => void) => (
    <Pressable focusable={false} onPress={onPress} style={[styles.button, {left}]}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.screen}>
      <View ref={outer} focusable style={styles.outer} {...log('Outer')}>
        <Text style={styles.label}>Outer</Text>
        <View ref={inner} focusable style={styles.inner} />
      </View>
      <TextInput style={styles.input} {...log('Input')} />
      {button('Focus Outer', 24, () => outer.current?.focus())}
      {button('Focus Inner', 208, () => inner.current?.focus())}
      {button('Blur Outer', 392, () => outer.current?.blur())}
      <View style={styles.log}>
        {events.length > 0 ? (
          events.map((event, index) => (
            <Text key={index} style={styles.body}>
              {event}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No events</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  outer: {
    position: 'absolute',
    left: 24,
    top: 24,
    width: 160,
    height: 96,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  inner: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 48,
    height: 48,
    borderRadius: 4,
    backgroundColor: '#3584e4',
  },
  input: {
    position: 'absolute',
    left: 208,
    top: 24,
    width: 200,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#9a9996',
    fontSize: 15,
    color: '#3d3846',
  },
  button: {
    position: 'absolute',
    top: 144,
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  label: {fontSize: 15, color: '#3d3846'},
  log: {position: 'absolute', left: 24, top: 208, gap: 4},
  body: {fontSize: 13, color: '#3d3846'},
});
