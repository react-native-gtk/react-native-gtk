import {HeartIcon} from '@react-native-gtk/icons';
import {useRef} from 'react';
import {FlatList, Image, StyleSheet, Text, View} from 'react-native';

import Settings from './Settings';
import useBenchmark, {SERVER, type Report} from './useBenchmark';

// What run.mts measures: startup, memory, mounting many views, texts and
// icons, idle CPU, scrolling a long list, with and without images, and
// mounting and resizing a settings page, with the widgets package and in
// plain views.
type Kind =
  | 'empty'
  | 'views'
  | 'text'
  | 'icons'
  | 'list'
  | 'imageList'
  | 'settingsWidgets'
  | 'settingsViews';

export default function App() {
  const list = useRef<FlatList<number>>(null);
  const scrolled = useRef(0);
  const rendered = useRef({first: 0, last: 0});
  const imagesLoaded = useRef(0);

  // Scrolls the list for `scrollMs`, and reports how far, and whether the rows
  // on screen had been rendered yet.
  const scroll = (scrollMs: number) =>
    new Promise<Report>(resolve => {
      const began = Date.now();
      let offset = 0;
      let ticks = 0;
      let blankTicks = 0;
      const timer = setInterval(() => {
        offset += 20;
        list.current?.scrollToOffset({offset, animated: false});
        ticks++;
        const firstVisible = Math.floor(scrolled.current / ROW_HEIGHT);
        if (firstVisible < rendered.current.first || firstVisible > rendered.current.last) {
          blankTicks++;
        }
        if (Date.now() - began > scrollMs) {
          clearInterval(timer);
          resolve({
            scrolledTo: scrolled.current,
            scrollTicks: ticks,
            blankTicks,
            imagesLoaded: imagesLoaded.current,
          });
        }
        // Faster than any display refreshes, so every refresh has something
        // new to show, and one that shows nothing was missed.
      }, 8);
    });
  const scenario = useBenchmark(scroll);

  if (scenario == null) {
    return <View style={styles.screen} />;
  }
  const items = Array.from({length: scenario.count}, (_, index) => index);
  switch (scenario.kind as Kind) {
    case 'empty':
      return <View style={styles.screen} />;
    case 'views':
      return (
        <View style={styles.grid}>
          {items.map(item => (
            <View key={item} style={styles.cell} />
          ))}
        </View>
      );
    case 'icons':
      return (
        <View style={styles.grid}>
          {items.map(item => (
            <HeartIcon key={item} />
          ))}
        </View>
      );
    case 'text':
      return (
        <View style={styles.grid}>
          {items.map(item => (
            <Text key={item} style={styles.cell}>
              {item}
            </Text>
          ))}
        </View>
      );
    case 'settingsWidgets':
    case 'settingsViews':
      return <Settings widgets={scenario.kind === 'settingsWidgets'} count={scenario.count} />;
    case 'list':
    case 'imageList':
      return (
        <FlatList
          ref={list}
          style={styles.screen}
          data={items}
          getItemLayout={(_, index) => ({
            length: ROW_HEIGHT,
            offset: ROW_HEIGHT * index,
            index,
          })}
          onScroll={event => {
            scrolled.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          onViewableItemsChanged={({viewableItems}) => {
            const indexes = viewableItems.map(item => item.index ?? 0);
            if (indexes.length > 0) {
              rendered.current = {
                first: Math.min(...indexes),
                last: Math.max(...indexes),
              };
            }
          }}
          renderItem={({item}) => (
            <Row
              item={item}
              onImageLoad={
                scenario.kind === 'imageList'
                  ? () => {
                      imagesLoaded.current++;
                    }
                  : undefined
              }
            />
          )}
        />
      );
  }
}

const ROW_HEIGHT = 72;

// A row of a chat list: an avatar, a name and the last message. The avatar is an
// image of its own, from its own address, with `onImageLoad`.
function Row({item, onImageLoad}: {item: number; onImageLoad?: () => void}) {
  return (
    <View style={styles.row}>
      {onImageLoad != null ? (
        <Image
          style={styles.avatar}
          source={{uri: `${SERVER}/avatar?${item}`}}
          onLoad={onImageLoad}
        />
      ) : (
        <View style={styles.avatar} />
      )}
      <View style={styles.rowText}>
        <Text style={styles.name} numberOfLines={1}>
          Contact {item}
        </Text>
        <Text numberOfLines={1}>
          The last message of this conversation, long enough to truncate on narrow windows, number{' '}
          {item}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#ffffff'},
  grid: {flex: 1, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden'},
  cell: {width: 20, height: 20, margin: 1, backgroundColor: '#99c1f1'},
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
    backgroundColor: '#3584e4',
  },
  rowText: {flex: 1},
  name: {fontWeight: 'bold'},
});
