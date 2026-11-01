import {type RefObject, useCallback, useRef, useState} from 'react';
import {
  FlatList,
  type FlatListProps,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type Message = {id: number; lines: number};

// Message heights that vary, the same on every run: 1 to 4 lines of 20, in a
// bubble with 8 of padding, and 4 between messages.
const message = (id: number): Message => ({
  id,
  lines: 1 + (Math.abs(id) * 7) % 4,
});
// From `first` to `last`, the oldest first.
const messages = (first: number, last: number) =>
  Array.from({length: last - first + 1}, (_, index) => message(first + index));

const keyOf = (item: Message) => String(item.id);

function Bubble({
  item,
  onPress,
}: {
  item: Message;
  onPress: (id: number) => void;
}) {
  return (
    <Pressable focusable onPress={() => onPress(item.id)} style={styles.bubble}>
      <Text style={styles.text}>
        {`Message ${item.id}`}
        {'\n.'.repeat(item.lines - 1)}
      </Text>
    </Pressable>
  );
}

type Props = Partial<Omit<FlatListProps<Message>, 'data'>> & {
  data: Message[];
  left: number;
  label: string;
};

// The two ways to build a chat list, side by side and 360 by 500: on the left at
// (24, 60), `inverted`, whose data has the newest first, and on the right at
// (416, 60), a list that opens at its end, whose data has the oldest first. Both
// show messages 500 to 1000, and start at message 1000. Each is told when it
// nears its older end, and loads 100 older messages, to 0. Above them, 112 by 28:
// at (24, 24), a button that adds a newest message to both; at (154, 24), one that
// takes the inverted list back to its newest; then each list's offset, and the
// last message pressed. Messages take the keyboard focus.
export default function ChatLists() {
  const [oldest, setOldest] = useState(500);
  const [newest, setNewest] = useState(1000);
  const [readouts, setReadouts] = useState<Record<string, string>>({});
  const [pressed, setPressed] = useState('none');
  const invertedRef = useRef<FlatList<Message>>(null);
  const loadOlder = useCallback(() => {
    setOldest(current => Math.max(0, current - 100));
  }, []);
  const chronological = messages(oldest, newest);
  const reversed = [...chronological].reverse();
  const report = (label: string) => (offset: number) =>
    setReadouts(current => ({...current, [label]: String(Math.round(offset))}));
  return (
    <View style={styles.screen}>
      <Pressable
        onPress={() => setNewest(current => current + 1)}
        style={styles.button}>
        <Text style={styles.text}>New message</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          if (Number(readouts.inverted ?? 0) > 0) {
            console.log('Back to the newest from older messages');
          }
          invertedRef.current?.scrollToOffset({offset: 0, animated: false});
        }}
        style={[styles.button, {left: 154}]}>
        <Text style={styles.text}>To newest</Text>
      </Pressable>
      <Text style={[styles.readout, {left: 280}]}>
        Inverted at {readouts.inverted ?? 0}, normal at {readouts.normal ?? 0},
        oldest {oldest}, newest {newest}, pressed {pressed}
      </Text>
      <Chat
        left={24}
        label="inverted"
        inverted
        listRef={invertedRef}
        // A new message leaves someone reading older ones where they are, and
        // shows to someone at the newest, as chat apps do.
        maintainVisibleContentPosition={{
          minIndexForVisible: 0,
          autoscrollToTopThreshold: 10,
        }}
        data={reversed}
        onEndReached={loadOlder}
        onOffset={report('inverted')}
        onPressMessage={id => setPressed(`inverted ${id}`)}
      />
      <Chat
        left={416}
        label="normal"
        data={chronological}
        // Messages of varying heights rule out initialScrollIndex, as on every
        // platform, so it scrolls to its end as it grows, until the user scrolls.
        followsEnd
        maintainVisibleContentPosition={{minIndexForVisible: 0}}
        onStartReached={loadOlder}
        onOffset={report('normal')}
        onPressMessage={id => setPressed(`normal ${id}`)}
      />
    </View>
  );
}

function Chat({
  left,
  label,
  onOffset,
  followsEnd = false,
  onPressMessage,
  listRef: givenRef,
  ...props
}: Props & {
  listRef?: RefObject<FlatList<Message> | null>;
  onOffset: (offset: number) => void;
  followsEnd?: boolean;
  onPressMessage: (id: number) => void;
}) {
  const ownRef = useRef<FlatList<Message>>(null);
  const listRef = givenRef ?? ownRef;
  const atEnd = useRef(true);
  return (
    <FlatList
      {...props}
      ref={listRef}
      testID={label}
      style={[styles.list, {left}]}
      keyExtractor={keyOf}
      renderItem={({item}) => <Bubble item={item} onPress={onPressMessage} />}
      windowSize={5}
      scrollEventThrottle={16}
      onContentSizeChange={() => {
        if (followsEnd && atEnd.current) {
          listRef.current?.scrollToEnd({animated: false});
        }
      }}
      onScroll={event => {
        const {contentOffset, contentSize, layoutMeasurement} =
          event.nativeEvent;
        onOffset(contentOffset.y);
        atEnd.current =
          contentOffset.y + layoutMeasurement.height >= contentSize.height - 4;
      }}
    />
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
    top: 30,
    fontSize: 13,
    color: '#3d3846',
  },
  list: {
    position: 'absolute',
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
