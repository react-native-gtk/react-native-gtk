import {useCallback, useRef, useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';

type Message = {id: number; lines: number};

// Message heights that vary, the same on every run: 1 to 4 lines of 20, in a
// bubble with 8 of padding, and 4 between messages.
const message = (id: number): Message => ({
  id,
  lines: 1 + ((Math.abs(id) * 7) % 4),
});
// From `newest` down to `oldest`, the newest first.
const messages = (oldest: number, newest: number) =>
  Array.from({length: newest - oldest + 1}, (_, index) => message(newest - index));

const keyOf = (item: Message) => String(item.id);

function Bubble({item, onPress}: {item: Message; onPress: (id: number) => void}) {
  return (
    <Pressable focusable onPress={() => onPress(item.id)} style={styles.bubble}>
      <Text style={styles.text}>
        {`Message ${item.id}`}
        {'\n.'.repeat(item.lines - 1)}
      </Text>
    </Pressable>
  );
}

// A chat as React Native apps build one: an `inverted` FlatList, 360 by 500 at
// (24, 60), whose data has the newest first. It shows messages 40 to 100, and
// starts at message 100. Half a screen from its older end, it loads 20 older
// messages, to 0. Above it, 112 by 28: at (24, 24), a button that adds a
// newest message; at (154, 24), one that takes the list back to its newest;
// then, from (280, 30), the list's offset, the oldest and newest messages, and
// the last message pressed. Messages take the keyboard focus.
export default function ChatLists() {
  const [oldest, setOldest] = useState(40);
  const [newest, setNewest] = useState(100);
  const [offset, setOffset] = useState(0);
  const [pressed, setPressed] = useState('none');
  const listRef = useRef<FlatList<Message>>(null);
  const loadOlder = useCallback(() => {
    setOldest(current => Math.max(0, current - 20));
  }, []);
  return (
    <View style={styles.screen}>
      <Pressable onPress={() => setNewest(current => current + 1)} style={styles.button}>
        <Text style={styles.text}>New message</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          if (offset > 0) {
            console.log('Back to the newest from older messages');
          }
          listRef.current?.scrollToOffset({offset: 0, animated: false});
        }}
        style={[styles.button, {left: 154}]}>
        <Text style={styles.text}>To newest</Text>
      </Pressable>
      <Text style={styles.readout}>
        At {offset}, oldest {oldest}, newest {newest}, pressed {pressed}
      </Text>
      <FlatList
        ref={listRef}
        inverted
        style={styles.list}
        data={messages(oldest, newest)}
        keyExtractor={keyOf}
        renderItem={({item}) => <Bubble item={item} onPress={id => setPressed(String(id))} />}
        windowSize={5}
        scrollEventThrottle={16}
        // A new message leaves someone reading older ones where they are, and
        // shows to someone at the newest, as chat apps do.
        maintainVisibleContentPosition={{minIndexForVisible: 0, autoscrollToTopThreshold: 10}}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        onScroll={event => setOffset(Math.round(event.nativeEvent.contentOffset.y))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  button: {
    position: 'absolute',
    left: 24,
    top: 24,
    width: 112,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#deddda',
  },
  readout: {
    position: 'absolute',
    left: 280,
    top: 30,
    fontSize: 13,
    color: '#3d3846',
  },
  list: {
    position: 'absolute',
    left: 24,
    top: 60,
    width: 360,
    height: 500,
    backgroundColor: '#ffffff',
  },
  bubble: {
    margin: 2,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#99c1f1',
  },
  text: {fontSize: 15, lineHeight: 20, color: '#241f31'},
});
