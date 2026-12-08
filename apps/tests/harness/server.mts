// The tests' HTTP and WebSocket server.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import url from 'node:url';

import {fail} from './process.mts';

const ASSETS_DIR = path.resolve(import.meta.dirname, '../assets');
// What the screens request over the network: assets/, over HTTP, and the
// Network and NetworkCache screens' endpoints, under /network/.
const TEST_SERVER_PORT = 47613;

// Serves the files in assets/, the Network screen's endpoints under
// /network/, with a WebSocket that echoes, and 404 for anything else. Closing
// it ends its connections.
export function startTestServer(): Promise<http.Server> {
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (pathname.startsWith('/network/cache/')) {
      const run = new URL(request.url ?? '/', 'http://localhost').searchParams.get('run') ?? '';
      serveCache(request, response, pathname.slice('/network/cache/'.length), run);
      return;
    }
    if (pathname.startsWith('/network/')) {
      serveNetwork(request, response, pathname.slice('/network/'.length));
      return;
    }
    fs.readFile(path.join(ASSETS_DIR, path.basename(pathname)), (error, data) => {
      response.writeHead(error == null ? 200 : 404);
      response.end(error == null ? data : undefined);
    });
  });
  const sockets = new Set<import('node:stream').Duplex>();
  server.on('upgrade', (request, socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    echoWebSocket(request, socket);
  });
  server.on('close', () => {
    for (const socket of sockets) {
      socket.destroy();
    }
  });
  const close = server.close.bind(server);
  server.close = callback => {
    server.closeAllConnections();
    return close(callback);
  };
  return new Promise(resolve => {
    server.once('error', error =>
      fail(`Could not serve on port ${TEST_SERVER_PORT}: ${error.message}`),
    );
    server.listen(TEST_SERVER_PORT, '127.0.0.1', () => resolve(server));
  });
}

// How many full responses each cache endpoint gave, and how many it
// answered with 304, by route and the screen run's key (`?run=`).
const cacheCounts = new Map<string, number>();

function count(key: string): number {
  const counted = (cacheCounts.get(key) ?? 0) + 1;
  cacheCounts.set(key, counted);
  return counted;
}

// The NetworkCache screen's endpoints, under /network/cache/: each says how
// many full responses it gave for the run, as a client's cache would keep
// the first.
function serveCache(
  request: http.IncomingMessage,
  response: http.ServerResponse,
  route: string,
  run: string,
): void {
  const key = `${route} ${run}`;
  switch (route) {
    case 'fresh':
      // Fresh for an hour.
      response.writeHead(200, {'Cache-Control': 'max-age=3600'});
      response.end(String(count(key)));
      return;
    case 'vary':
      // Fresh too, but for requests with the same Accept-Language only.
      response.writeHead(200, {'Cache-Control': 'max-age=3600', Vary: 'Accept-Language'});
      response.end(String(count(key)));
      return;
    case 'revalidated':
      // Stale at once: the client asks again with its ETag, and keeps its copy.
      if (request.headers['if-none-match'] === '"v1"') {
        count(`304 ${key}`);
        response.writeHead(304, {ETag: '"v1"', 'Cache-Control': 'max-age=0'});
        response.end();
        return;
      }
      response.writeHead(200, {ETag: '"v1"', 'Cache-Control': 'max-age=0'});
      response.end(String(count(key)));
      return;
    case 'revalidations':
      response.writeHead(200, {'Cache-Control': 'no-store'});
      response.end(String(cacheCounts.get(`304 revalidated ${run}`) ?? 0));
      return;
    default:
      response.writeHead(404);
      response.end();
  }
}

// The Network screen's endpoints.
function serveNetwork(
  request: http.IncomingMessage,
  response: http.ServerResponse,
  route: string,
): void {
  switch (route) {
    case 'text':
      response.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'});
      response.end('Hello, wörld ✓');
      return;
    case 'latin1':
      // café, in ISO-8859-1.
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=iso-8859-1',
      });
      response.end(Buffer.from([0x63, 0x61, 0x66, 0xe9]));
      return;
    case 'json':
      response.writeHead(200, {'Content-Type': 'application/json'});
      response.end(JSON.stringify({answer: 42}));
      return;
    case 'bytes':
      response.writeHead(200, {'Content-Type': 'application/octet-stream'});
      response.end(Buffer.from([1, 2, 3]));
      return;
    case 'headers':
      response.setHeader('X-Test', 'one');
      response.setHeader('X-Multi', ['a', 'b']);
      response.writeHead(201);
      response.end();
      return;
    case 'redirect':
      response.writeHead(302, {Location: '/network/text'});
      response.end();
      return;
    case 'set-cookie':
      response.writeHead(200, {'Set-Cookie': 'flavor=oat; Path=/'});
      response.end();
      return;
    case 'cookie':
      response.writeHead(200, {'Content-Type': 'text/plain'});
      response.end(request.headers.cookie ?? 'no cookie');
      return;
    case 'slow':
      setTimeout(() => response.end('late'), 1500);
      return;
    case 'stream':
      // éé, with each é split between two chunks.
      response.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'});
      response.write(Buffer.from([0xc3]));
      setTimeout(() => response.write(Buffer.from([0xa9, 0xc3])), 50);
      setTimeout(() => response.end(Buffer.from([0xa9])), 100);
      return;
    case 'file-uri':
      response.end(url.pathToFileURL(path.join(ASSETS_DIR, 'note.txt')).href);
      return;
    case 'echo': {
      const chunks: Buffer[] = [];
      request.on('data', chunk => chunks.push(chunk));
      request.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        const type = request.headers['content-type'] ?? '';
        response.writeHead(200, {'Content-Type': 'application/json'});
        response.end(
          JSON.stringify({
            method: request.method,
            // Without the multipart boundary, which changes every time.
            type: type.split('; boundary=')[0],
            // Form data's fields and files, or the body.
            body: type.startsWith('multipart/form-data')
              ? [
                  ...body.matchAll(
                    /name="([^"]*)"(; filename="([^"]*)")?\r\n(?:[^\r\n]+\r\n)*\r\n([^\r]*)/g,
                  ),
                ]
                  .map(([, name, , filename, value]) =>
                    filename != null ? `${name}=${filename}:${value}` : `${name}=${value}`,
                  )
                  .join(' ')
              : body,
          }),
        );
      });
      return;
    }
    default:
      response.writeHead(404);
      response.end();
  }
}

// Answers a WebSocket handshake, then echoes what the client sends: text as
// "echo: <text>", binary as is. "close" closes the socket with code 4001.
function echoWebSocket(request: http.IncomingMessage, socket: import('node:stream').Duplex): void {
  const key = request.headers['sec-websocket-key'];
  if (key == null || !request.url?.startsWith('/network/socket')) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  const protocol = request.headers['sec-websocket-protocol']?.split(',')[0];
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n' +
      `Connection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n` +
      (protocol != null ? `Sec-WebSocket-Protocol: ${protocol.trim()}\r\n` : '') +
      '\r\n',
  );
  const send = (opcode: number, payload: Buffer) => {
    // Short payloads only, which is all the screen sends.
    socket.write(Buffer.concat([Buffer.from([0x80 | opcode, payload.length]), payload]));
  };
  let pending = Buffer.alloc(0);
  // Whether the server started closing, which the client's close then ends.
  let closing = false;
  socket.on('data', (data: Buffer) => {
    pending = Buffer.concat([pending, data]);
    // Client frames are masked; the screen's are short.
    while (pending.length >= 6) {
      const opcode = pending[0] & 0x0f;
      const length = pending[1] & 0x7f;
      if (pending.length < 6 + length) {
        return;
      }
      const mask = pending.subarray(2, 6);
      const payload = Buffer.from(
        pending.subarray(6, 6 + length).map((byte, i) => byte ^ mask[i % 4]),
      );
      pending = pending.subarray(6 + length);
      if (opcode === 1 && payload.toString() === 'close') {
        // 4001, with a reason.
        send(8, Buffer.concat([Buffer.from([0x0f, 0xa1]), Buffer.from('bye')]));
        closing = true;
      } else if (opcode === 1) {
        send(1, Buffer.from(`echo: ${payload}`));
      } else if (opcode === 2) {
        send(2, payload);
      } else if (opcode === 8) {
        if (!closing) {
          send(8, payload);
        }
        socket.end();
      } else if (opcode === 9) {
        send(10, payload);
      }
    }
  });
}
