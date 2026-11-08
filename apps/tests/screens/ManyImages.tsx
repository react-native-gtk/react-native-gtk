import {useEffect, useRef, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const SERVER = 'http://127.0.0.1:47613';
const COUNT = 24;

// A grid of 24 images from one server, each from an address of its own, as a
// list of avatars is: 6 rows of 4, each 48 square with a gap of 8, from (24, 24).
// Below them, at y 368, how many loaded, then what a request to the same server
// answered once they all had: requests must not wait for images that are done.
// Logs "Many images: done" once it has answered.
export default function ManyImages() {
  const [loaded, setLoaded] = useState(0);
  const [answer, setAnswer] = useState('pending');
  const requested = useRef(false);
  useEffect(() => {
    if (loaded === COUNT && !requested.current) {
      requested.current = true;
      fetch(`${SERVER}/note.txt`).then(
        response => setAnswer(`status ${response.status}`),
        error => setAnswer(`failed: ${error.message}`),
      );
    }
  }, [loaded]);
  useLogWhenDone('Many images: done', answer !== 'pending');
  return (
    <View style={styles.screen}>
      <View style={styles.grid}>
        {Array.from({length: COUNT}, (_, index) => (
          <Image
            key={index}
            style={styles.image}
            source={{uri: `${SERVER}/quadrants.png?${index}`}}
            onLoad={() => setLoaded(count => count + 1)}
          />
        ))}
      </View>
      <Text style={styles.body}>
        Loaded {loaded} of {COUNT}; request: {answer}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 8},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: 216},
  image: {width: 48, height: 48},
  body: {fontSize: 15, color: '#3d3846'},
});
