import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

// Served by run.mts while the tests run.
const SERVER = 'http://127.0.0.1:47613/network';

// Sends a request with XMLHttpRequest, and resolves with it once it ends.
function send(
  method: string,
  url: string,
  setUp?: (request: XMLHttpRequest) => void,
  body?: string | FormData,
): Promise<XMLHttpRequest> {
  return new Promise(resolve => {
    const request = new XMLHttpRequest();
    request.open(method, url);
    setUp?.(request);
    request.onloadend = () => resolve(request);
    request.send(body ?? null);
  });
}

async function echo(body: string | FormData): Promise<string> {
  const request = await send('POST', `${SERVER}/echo`, undefined, body);
  const {method, type, body: echoed} = JSON.parse(request.responseText);
  return `${method} ${type} ${echoed}`;
}

// Opens a WebSocket that echoes, sends text and binary, and has the server
// close it.
function webSocket(): Promise<string> {
  return new Promise(resolve => {
    const events: string[] = [];
    // With what React Native's WebSocket has, which its types leave out.
    const socket = new WebSocket('ws://127.0.0.1:47613/network/socket', [
      'chat',
    ]) as WebSocket & {protocol: string; binaryType: 'blob' | 'arraybuffer'};
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      events.push(socket.protocol);
      socket.send('hello');
    };
    socket.onmessage = ({data}) => {
      if (typeof data === 'string') {
        events.push(data);
        socket.send(new Uint8Array([1, 2, 3]).buffer);
      } else {
        events.push([...new Uint8Array(data as ArrayBuffer)].join(','));
        socket.send('close');
      }
    };
    socket.onclose = ({code, reason}) => {
      events.push(`closed ${code} ${reason}`);
      resolve(events.join(', '));
    };
  });
}

// What XMLHttpRequest sends and gets, each check's result on a line of its
// own, 20 apart from (24, 24); then WebSocket's.
const CHECKS: Array<[string, () => Promise<string>]> = [
  ['text', async () => (await send('GET', `${SERVER}/text`)).responseText],
  ['latin-1', async () => (await send('GET', `${SERVER}/latin1`)).responseText],
  [
    'json',
    async () => {
      const request = await send('GET', `${SERVER}/json`, request => {
        request.responseType = 'json';
      });
      return String(request.response.answer);
    },
  ],
  [
    'arraybuffer',
    async () => {
      const request = await send('GET', `${SERVER}/bytes`, request => {
        request.responseType = 'arraybuffer';
      });
      return [...new Uint8Array(request.response)].join(',');
    },
  ],
  [
    'headers',
    async () => {
      const request = await send('GET', `${SERVER}/headers`);
      return `${request.status} ${request.getResponseHeader('X-Test')} ${request.getResponseHeader('X-Multi')}`;
    },
  ],
  [
    'redirect',
    async () =>
      (await send('GET', `${SERVER}/redirect`)).responseURL.slice(
        SERVER.length,
      ),
  ],
  ['post', () => echo('hi')],
  [
    'upload',
    async () => {
      let progress = 'none';
      await send(
        'POST',
        `${SERVER}/echo`,
        request => {
          request.upload.onprogress = ({loaded, total}) => {
            progress = `${loaded}/${total}`;
          };
        },
        'hello',
      );
      return progress;
    },
  ],
  [
    'form data',
    async () => {
      const fileUri = (await send('GET', `${SERVER}/file-uri`)).responseText;
      const form = new FormData();
      form.append('greeting', 'hello');
      form.append('note', {uri: fileUri, name: 'note.txt', type: 'text/plain'});
      return echo(form);
    },
  ],
  [
    'file',
    async () => {
      const fileUri = (await send('GET', `${SERVER}/file-uri`)).responseText;
      return (await send('GET', fileUri)).responseText.trim();
    },
  ],
  [
    'data URI',
    async () =>
      (await send('GET', 'data:text/plain;base64,SGk=')).responseText,
  ],
  [
    'cookie',
    async () => {
      await send('GET', `${SERVER}/set-cookie`);
      return (await send('GET', `${SERVER}/cookie`)).responseText;
    },
  ],
  [
    'timeout',
    async () => {
      let result = 'no timeout';
      await send('GET', `${SERVER}/slow`, request => {
        request.timeout = 100;
        request.ontimeout = () => {
          result = 'timed out';
        };
      });
      return result;
    },
  ],
  [
    'abort',
    () =>
      new Promise(resolve => {
        const request = new XMLHttpRequest();
        request.open('GET', `${SERVER}/slow`);
        request.onabort = () => resolve('aborted');
        request.onload = () => resolve('loaded');
        request.send();
        request.abort();
      }),
  ],
  [
    'stream',
    async () =>
      (
        await send('GET', `${SERVER}/stream`, request => {
          // Streams the text, a chunk at a time.
          request.onprogress = () => {};
        })
      ).responseText,
  ],
  ['WebSocket', webSocket],
];

export default function Network() {
  const [results, setResults] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      for (const [, check] of CHECKS) {
        let result: string;
        try {
          result = await check();
        } catch (error) {
          result = `failed: ${(error as Error).message}`;
        }
        setResults(results => [...results, result]);
      }
    })();
  }, []);
  return (
    <View style={styles.screen}>
      {CHECKS.map(([label], index) => (
        <Text key={label} style={styles.line}>
          {label}: {results[index] ?? 'pending'}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24},
  line: {height: 20, fontSize: 13, color: '#3d3846'},
});
