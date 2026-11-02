import NativeFileSystem from './NativeFileSystem';

// expo-file-system's DirectoryCreateOptions, for what Directory does so far.
export type DirectoryCreateOptions = {
  // Makes the directories it is in too, if they are missing.
  intermediates?: boolean;
  // Does nothing if the directory already exists, rather than throwing.
  idempotent?: boolean;
};

const FILE_SCHEME = 'file://';

// A directory on the file system, which need not exist, as expo-file-system's
// Directory: its file:// URI, which ends in a slash, and its name.
export class Directory {
  readonly uri: string;

  // The directory at a file:// URI, or a Directory, then the names, or paths
  // relative to it, of the directories in it, as in
  // `new Directory(Paths.document, 'database')`.
  constructor(...uris: (string | Directory)[]) {
    const [first, ...rest] = uris.map(uri => (typeof uri === 'string' ? uri : uri.uri));
    if (first == null || !first.startsWith(FILE_SCHEME)) {
      throw new TypeError(`A Directory needs a file:// URI, not ${String(first)}`);
    }
    // Its path's segments, percent-encoded as in a URI, without "." and
    // "..".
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
    this.uri = `${FILE_SCHEME}/${segments.map(segment => `${segment}/`).join('')}`;
  }

  // Its last segment, decoded.
  get name(): string {
    const segments = this.uri.slice(FILE_SCHEME.length).split('/');
    return decodeURIComponent(segments[segments.length - 2] ?? '');
  }

  // Whether it exists, as a directory.
  get exists(): boolean {
    return NativeFileSystem.directoryExists(this.uri);
  }

  // Makes it. Throws if anything is already there, unless `idempotent` and it
  // is a directory, or if the directory it is in is missing, unless
  // `intermediates`.
  create(options: DirectoryCreateOptions = {}): void {
    if (options.idempotent === true && this.exists) {
      return;
    }
    NativeFileSystem.createDirectory(this.uri, options.intermediates === true);
  }
}
