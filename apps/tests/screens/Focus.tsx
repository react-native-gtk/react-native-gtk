import {useRef, useState, type ComponentRef} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
  type BlurEvent,
  type FocusEvent,
} from 'react-native';

// Focusable boxes, 96 by 72 at y 24, written in another order than they are
// placed: One at x 248, Two at x 24, Three at x 136, with a focusable child,
// Four, 24 by 24 in its bottom right corner, whose focus events bubble to
// Three. A view that is not focusable is at x 360. A
// button, 200 by 48 at (24, 120), counts its presses, and becomes a link
// once pressed. Another, 200 by 48 at (248, 120), which Tab skips, gives the
// view that is not focusable the focus of assistive technologies. The focus
// and blur events are listed from y 192.
export default function Focus() {
  const [events, setEvents] = useState<string[]>([]);
  const [presses, setPresses] = useState(0);
  const [focused, setFocused] = useState<string | null>(null);
  const notFocusable = useRef<ComponentRef<typeof View>>(null);
  // Focus events bubble: a view also gets its children's.
  const log = (name: string) => {
    // Read as the event is dispatched, which clears currentTarget after.
    const add = (event: FocusEvent | BlurEvent, type: string) => {
      const own = event.target === event.currentTarget;
      setEvents(current => [
        ...current,
        `${name} ${type}${own ? '' : ', from inside'}`,
      ]);
      return own;
    };
    return {
      onFocus: (event: FocusEvent) => {
        if (add(event, 'focus')) {
          setFocused(name);
        }
      },
      onBlur: (event: BlurEvent) => {
        if (add(event, 'blur')) {
          setFocused(current => (current === name ? null : current));
        }
      },
    };
  };
  const box = (name: string, left: number) => [
    styles.box,
    {left},
    focused === name && styles.focused,
  ];
  return (
    <View style={styles.screen}>
      <View focusable style={box('One', 248)} {...log('One')}>
        <Text style={styles.label}>One</Text>
      </View>
      <View tabIndex={0} style={box('Two', 24)} {...log('Two')}>
        <Text style={styles.label}>Two</Text>
      </View>
      <View focusable style={box('Three', 136)} {...log('Three')}>
        <Text style={styles.label}>Three</Text>
        <View
          focusable
          style={[styles.child, focused === 'Four' && styles.focused]}
          {...log('Four')}
        />
      </View>
      <View
        ref={notFocusable}
        style={box('Not focusable', 360)}
        {...log('Not focusable')}>
        <Text style={styles.label}>Not focusable</Text>
      </View>
      <Pressable
        role={presses > 0 ? 'link' : 'button'}
        onPress={() => setPresses(count => count + 1)}
        style={[styles.button, focused === 'Button' && styles.focused]}
        {...log('Button')}>
        <Text style={styles.label}>Pressed {presses} times</Text>
      </Pressable>
      <Pressable
        focusable={false}
        onPress={() => {
          if (notFocusable.current != null) {
            AccessibilityInfo.sendAccessibilityEvent(
              notFocusable.current,
              'focus',
            );
          }
        }}
        style={[styles.button, {left: 248}]}>
        <Text style={styles.label}>Focus Not focusable</Text>
      </Pressable>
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
  box: {
    position: 'absolute',
    top: 24,
    width: 96,
    height: 72,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  child: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: '#3584e4',
  },
  button: {
    position: 'absolute',
    left: 24,
    top: 120,
    width: 200,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  focused: {borderWidth: 3, borderColor: '#1c71d8'},
  label: {fontSize: 15, color: '#3d3846'},
  log: {position: 'absolute', left: 24, top: 192, gap: 4},
  body: {fontSize: 13, color: '#3d3846'},
});
