import {useEffect, useState, type ReactNode} from 'react';
import {Image, StyleSheet, Text, View, type ImageResizeMode} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Served by the harness (harness/server.mts) while the tests run.
const SERVER = 'http://127.0.0.1:47613';

// A 4 by 4 checkerboard.
const CHECKERBOARD =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAG0lEQVR4nGP49vXLfxV5w/8wmgGZA6IZCKoAAJurKomGh5FeAAAAAElFTkSuQmCC';

const quadrants = require('../assets/quadrants.png');

// Cells are 100 by 100, at x 24, 148, 272, 396, 520 and 644, and y 24, 172
// and 320. Each row's labels are below it. The last lines report the
// network images' events and Image.getSize. Logs "Images: done" once every
// image has loaded or failed, and getSize has answered.
const IMAGE_COUNT = 15;

export default function Images() {
  const [ended, setEnded] = useState(0);
  const onLoadEnd = () => setEnded(count => count + 1);
  const [networkEvents, setNetworkEvents] = useState<string[]>([]);
  const [missingEvents, setMissingEvents] = useState<string[]>([]);
  const [size, setSize] = useState('pending');
  useEffect(() => {
    Image.getSize(`${SERVER}/quadrants.png`).then(
      ({width, height}) => setSize(`${width}x${height}`),
      error => setSize(`failed: ${error.message}`),
    );
  }, []);
  const record = (setEvents: (update: (events: string[]) => string[]) => void) => ({
    onLoadStart: () => setEvents(events => [...events, 'loadStart']),
    onLoad: ({nativeEvent: {source}}: {nativeEvent: {source: {width: number; height: number}}}) =>
      setEvents(events => [...events, `load ${source.width}x${source.height}`]),
    onError: ({nativeEvent: {error}}: {nativeEvent: {error: string}}) =>
      setEvents(events => [...events, `error: ${error}`]),
    onLoadEnd: () => {
      setEvents(events => [...events, 'loadEnd']);
      onLoadEnd();
    },
  });
  useLogWhenDone('Images: done', ended === IMAGE_COUNT && size !== 'pending');

  return (
    <View style={styles.screen}>
      {(['cover', 'contain', 'stretch', 'center', 'repeat', 'none'] as const).map(
        (resizeMode: ImageResizeMode, index) => (
          <Cell key={resizeMode} column={index} row={0} label={resizeMode}>
            <Image
              onLoadEnd={onLoadEnd}
              source={quadrants}
              resizeMode={resizeMode}
              style={styles.image}
            />
          </Cell>
        ),
      )}
      <Cell column={0} row={1} label="rounded">
        <Image onLoadEnd={onLoadEnd} source={quadrants} style={[styles.image, styles.rounded]} />
      </Cell>
      <Cell column={1} row={1} label="tint">
        <Image
          onLoadEnd={onLoadEnd}
          source={require('../assets/icon.png')}
          resizeMode="contain"
          style={[styles.image, {tintColor: '#e01b24'}]}
        />
      </Cell>
      <Cell column={2} row={1} label="blur">
        <Image onLoadEnd={onLoadEnd} source={quadrants} blurRadius={4} style={styles.image} />
      </Cell>
      <Cell column={3} row={1} label="svg">
        <Image
          onLoadEnd={onLoadEnd}
          source={require('../assets/shapes.svg')}
          resizeMode="contain"
          style={styles.image}
        />
      </Cell>
      <Cell column={4} row={1} label="jpeg">
        <Image
          onLoadEnd={onLoadEnd}
          source={require('../assets/photo.jpg')}
          resizeMode="contain"
          style={styles.image}
        />
      </Cell>
      <Cell column={5} row={1} label="@2x center">
        <Image
          onLoadEnd={onLoadEnd}
          source={require('../assets/badge.png')}
          resizeMode="center"
          style={styles.image}
        />
      </Cell>
      <Cell column={0} row={2} label="data uri">
        <Image
          onLoadEnd={onLoadEnd}
          source={{uri: CHECKERBOARD}}
          resizeMode="stretch"
          style={styles.image}
        />
      </Cell>
      <Cell column={1} row={2} label="network">
        <Image
          source={{uri: `${SERVER}/quadrants.png`}}
          style={styles.image}
          {...record(setNetworkEvents)}
        />
      </Cell>
      <Cell column={2} row={2} label="missing">
        <Image
          source={{uri: `${SERVER}/missing.png`}}
          style={styles.image}
          {...record(setMissingEvents)}
        />
      </Cell>
      <View style={styles.report}>
        <Text style={styles.text}>Network: {networkEvents.join(', ')}</Text>
        <Text style={styles.text}>Missing: {missingEvents.join(', ')}</Text>
        <Text style={styles.text}>Image.getSize: {size}</Text>
      </View>
    </View>
  );
}

type CellProps = {
  column: number;
  row: number;
  label: string;
  children: ReactNode;
};

function Cell({column, row, label, children}: CellProps) {
  return (
    <View style={[styles.cell, {left: 24 + column * 124, top: 24 + row * 148}]}>
      <View style={styles.frame}>{children}</View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  cell: {position: 'absolute', width: 100, gap: 4},
  frame: {width: 100, height: 100, backgroundColor: '#deddda'},
  image: {width: 100, height: 100},
  rounded: {borderRadius: 24, borderWidth: 4, borderColor: '#241f31'},
  label: {fontSize: 12, color: '#3d3846'},
  report: {position: 'absolute', left: 396, top: 320, gap: 8, width: 380},
  text: {fontSize: 13, color: '#3d3846'},
});
