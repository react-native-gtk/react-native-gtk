export const FILE_SCHEME = 'file://';

// The segments of a path made of a file:// URI, or a File's or Directory's,
// then names, or paths relative to it: percent-encoded as in a URI, without
// "." and "..".
export function segmentsOf(
  kind: 'File' | 'Directory',
  parts: (string | {readonly uri: string})[],
): string[] {
  const [first, ...rest] = parts.map(part => (typeof part === 'string' ? part : part.uri));
  if (first == null || !first.startsWith(FILE_SCHEME)) {
    throw new TypeError(`A ${kind} needs a file:// URI, not ${String(first)}`);
  }
  const segments: string[] = [];
  const add = (segment: string) => {
    if (segment === '..') {
      segments.pop();
    } else if (segment !== '' && segment !== '.') {
      segments.push(segment);
    }
  };
  first.slice(FILE_SCHEME.length).split('/').forEach(add);
  for (const path of rest) {
    for (const name of path.split('/')) {
      add(name === '.' || name === '..' ? name : encodeURIComponent(name));
    }
  }
  return segments;
}

// The file:// URI of the directory the segments name, which ends in a slash.
export function directoryUri(segments: string[]): string {
  return `${FILE_SCHEME}/${segments.map(segment => `${segment}/`).join('')}`;
}
