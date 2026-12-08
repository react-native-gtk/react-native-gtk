import {useEffect, useState} from 'react';
import {AppState, Image, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// A bundled image, which resolves to a URI as any image required does.
const icon = Image.resolveAssetSource(require('../assets/icon.png'))?.uri ?? '';

// Where the image is cached, as Image.queryCache says: "memory", or "none".
async function iconCache(): Promise<string> {
  const cache = await Image.queryCache([icon]);
  return cache[icon] ?? 'none';
}

// The system's warnings that memory is low, which AppState sends as
// memoryWarning, and which empty the image cache. Each line, from y 24:
// where a prefetched image is cached, then how many warnings came, and where
// it is cached after them. Logs "Memory: ready" once the image is
// prefetched, and "Memory warnings: <count>, image cache: <where>" after each
// warning.
export default function MemoryWarning() {
  const [prefetched, setPrefetched] = useState<string>();
  const [warnings, setWarnings] = useState(0);
  const [afterWarnings, setAfterWarnings] = useState<string>();
  useLogWhenDone('Memory: ready', prefetched !== undefined);
  useEffect(() => {
    Image.prefetch(icon)
      .then(iconCache)
      .then(setPrefetched, (error: Error) => setPrefetched(error.message));
    let count = 0;
    const subscription = AppState.addEventListener('memoryWarning', () => {
      const warning = ++count;
      iconCache().then(cache => {
        setWarnings(warning);
        setAfterWarnings(cache);
        console.log(`Memory warnings: ${warning}, image cache: ${cache}`);
      });
    });
    return () => subscription.remove();
  }, []);
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Prefetched image cache: {prefetched ?? '…'}</Text>
      <Text style={styles.text}>
        Memory warnings: {warnings}
        {afterWarnings !== undefined ? `, image cache: ${afterWarnings}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
