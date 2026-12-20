import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Served by the harness (harness/server.mts) while the tests run. Each run
// of the screen has a key of its own, so that what an earlier run cached, or
// one running beside it, is not this one's.
const CACHE = 'http://127.0.0.1:47613/network/cache';
const RUN = Math.random().toString(36).slice(2);

// A request's status, and its body: how many full responses the server gave
// for the route, so an answer that repeats the one before came from the cache.
async function answer(route: string, headers?: Record<string, string>): Promise<string> {
  const response = await fetch(`${CACHE}/${route}?run=${RUN}`, {headers});
  return `${response.status} ${await response.text()}`;
}

// What two requests for `route` get.
async function twice(route: string, headers?: Record<string, string>): Promise<string> {
  return `${await answer(route, headers)}, ${await answer(route, headers)}`;
}

// Whether requests for `route` come to be answered from the cache, within
// ten. The cache answers with a response only once it has written it to
// disk, which goes on after the app has read it: a request meanwhile goes to
// the server, and its response takes the place of the one being written.
async function untilCached(route: string): Promise<string> {
  let previous = await answer(route);
  for (let request = 0; request < 10; request++) {
    if (request > 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 100));
    }
    const next = await answer(route);
    if (next === previous) {
      return `${next.split(' ')[0]}, then from the cache`;
    }
    previous = next;
  }
  return `${previous}, never from the cache`;
}

// The HTTP cache, for fetch, as each line, from y 24, shows a route's
// answers: a fresh response is kept; one that varies by Accept-Language is
// not, so its second request gets the server's second response; a stale one
// is revalidated with its ETag, which the server answers once with 304, and
// kept. Logs "Network cache: done".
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
