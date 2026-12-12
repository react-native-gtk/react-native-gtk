import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Served by the harness (harness/server.mts) while the tests run. Each run
// of the screen has a key of its own, so that what an earlier run cached, or
// one running beside it, is not this one's.
const CACHE = 'http://127.0.0.1:47613/network/cache';
const RUN = Math.random().toString(36).slice(2);

async function answer(route: string, headers?: Record<string, string>): Promise<string> {
  const response = await fetch(`${CACHE}/${route}?run=${RUN}`, {headers});
  return `${response.status} ${await response.text()}`;
}

// What two requests for `route` get: each answer is how many full responses
// the server gave for it, so a second answer of 1 came from the cache.
async function twice(route: string, headers?: Record<string, string>): Promise<string> {
  return `${await answer(route, headers)}, ${await answer(route, headers)}`;
}

// What a request for `route` gets, and then what requests get until one
// repeats it, from the cache, or the tenth: the cache only answers with a
// response once it has written it to disk, which goes on after the app has
// read it, and a request meanwhile goes to the server.
async function untilCached(route: string): Promise<string> {
  const first = await answer(route);
  let last = '';
  for (let request = 0; request < 10 && last !== first; request++) {
    if (request > 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 100));
    }
    last = await answer(route);
  }
  return `${first}, ${last}`;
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
      const fresh = await untilCached('fresh');
      const vary = await twice('vary', {'Accept-Language': 'en'});
      const revalidated = await untilCached('revalidated');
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
