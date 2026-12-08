import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Served by the harness (harness/server.mts) while the tests run. Each run
// of the screen has a key of its own, so that what an earlier run cached, or
// one running beside it, is not this one's.
const CACHE = 'http://127.0.0.1:47613/network/cache';
const RUN = Math.random().toString(36).slice(2);

// What two requests for `route` get: each answer is how many full responses
// the server gave for it, so a second answer of 1 came from the cache.
async function twice(route: string, headers?: Record<string, string>): Promise<string> {
  const answers: string[] = [];
  for (let request = 0; request < 2; request++) {
    const response = await fetch(`${CACHE}/${route}?run=${RUN}`, {headers});
    answers.push(`${response.status} ${await response.text()}`);
  }
  return answers.join(', ');
}

// The HTTP cache, for fetch, as each line, from y 24, shows a route's two
// answers, with their status: a fresh response is kept; one that varies by
// Accept-Language is not; a stale one is revalidated with its ETag, which
// the server answers once with 304, and kept. Logs "Network cache: done".
export default function NetworkCache() {
  const [lines, setLines] = useState<string[]>([]);
  useLogWhenDone('Network cache: done', lines.length === 4);
  useEffect(() => {
    (async () => {
      const fresh = await twice('fresh');
      const vary = await twice('vary', {'Accept-Language': 'en'});
      const revalidated = await twice('revalidated');
      const revalidations = await (await fetch(`${CACHE}/revalidations?run=${RUN}`)).text();
      setLines([
        `Fresh: ${fresh}`,
        `Varies by language: ${vary}`,
        `Stale with an ETag: ${revalidated}`,
        `Revalidations: ${revalidations}`,
      ]);
    })();
  }, []);
  return (
    <View style={styles.screen}>
      {lines.map(line => (
        <Text key={line} style={styles.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, backgroundColor: '#ffffff'},
  text: {fontSize: 16, color: '#000000'},
});
