import {useEffect, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// Served by the harness (harness/server.mts) while the tests run.
const ORIGIN = 'http://127.0.0.1:47613';
const SERVER = `${ORIGIN}/network`;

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
    const socket = new WebSocket('ws://127.0.0.1:47613/network/socket', ['chat']) as WebSocket & {
      protocol: string;
      binaryType: 'blob' | 'arraybuffer';
    };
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

// Reads a Blob with FileReader.
function readBlob(blob: Blob, read: (reader: FileReader, blob: Blob) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    read(reader, blob);
  });
}

// Sends a Blob on a WebSocket whose binaryType is 'blob', which echoes it.
function webSocketBlob(): Promise<string> {
  return new Promise(resolve => {
    const socket = new WebSocket('ws://127.0.0.1:47613/network/socket') as WebSocket & {
      binaryType: 'blob' | 'arraybuffer';
    };
    socket.binaryType = 'blob';
    socket.onopen = () => socket.send(new Blob(['abc']));
    socket.onmessage = async ({data}) => {
      const text = await readBlob(data as Blob, (reader, blob) => reader.readAsText(blob));
      socket.close();
      resolve(`${(data as Blob).size} ${text}`);
    };
  });
}

// Shows a PNG it fetches as a Blob, by its object URL.
let showImage: (uri: string) => void = () => {};

// What XMLHttpRequest and fetch send and get, each check's result on a line
// of its own, 20 apart from (24, 24); then WebSocket's. The image fetched as
// a Blob is at (676, 24), 100 by 100.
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
    async () => (await send('GET', `${SERVER}/redirect`)).responseURL.slice(SERVER.length),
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
  ['data URI', async () => (await send('GET', 'data:text/plain;base64,SGk=')).responseText],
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
  ['fetch text', async () => (await fetch(`${SERVER}/text`)).text()],
  ['fetch json', async () => String((await (await fetch(`${SERVER}/json`)).json()).answer)],
  [
    'fetch blob',
    async () => {
      const blob = await (await fetch(`${SERVER}/bytes`)).blob();
      return `${blob.size} ${blob.type}`;
    },
  ],
  [
    'fetch arrayBuffer',
    async () => [...new Uint8Array(await (await fetch(`${SERVER}/bytes`)).arrayBuffer())].join(','),
  ],
  [
    'data URL',
    () =>
      readBlob(new Blob(['hi'], {type: 'text/plain', lastModified: 0}), (reader, blob) =>
        reader.readAsDataURL(blob),
      ),
  ],
  [
    'Blob upload',
    async () => {
      const response = await fetch(`${SERVER}/echo`, {
        method: 'POST',
        body: new Blob(['a Blob'], {type: 'text/plain', lastModified: 0}),
      });
      const {method, type, body} = await response.json();
      return `${method} ${type} ${body}`;
    },
  ],
  [
    'object URL',
    async () => {
      const blob = await (await fetch(`${SERVER}/text`)).blob();
      return (await fetch(URL.createObjectURL(blob))).text();
    },
  ],
  ['WebSocket blob', webSocketBlob],
  [
    'image Blob',
    async () => {
      const blob = await (await fetch(`${ORIGIN}/quadrants.png`)).blob();
      showImage(URL.createObjectURL(blob));
      return `${blob.size} bytes`;
    },
  ],
];

// Logs "Network: done" once every check has answered, and the image shows.
export default function Network() {
  const [results, setResults] = useState<string[]>([]);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageEnded, setImageEnded] = useState(false);
  useLogWhenDone(
    'Network: done',
    results.length === CHECKS.length && (imageUri == null || imageEnded),
  );
  showImage = setImageUri;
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
      {imageUri != null && (
        <Image
          source={{uri: imageUri}}
          style={styles.image}
          onLoadEnd={() => setImageEnded(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24},
  line: {height: 20, fontSize: 13, color: '#3d3846'},
  image: {position: 'absolute', left: 676, top: 24, width: 100, height: 100},
});
