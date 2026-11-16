import {dialogOptions, File, type PickOptions} from './File';
import NativeFileSystem from './NativeFileSystem';
import {directoryUri, segmentsOf} from './uri';

export type DirectoryCreateOptions = {
  // Makes the directories it is in too, if they are missing.
  intermediates?: boolean;
  // Does nothing if the directory already exists, rather than throwing.
  idempotent?: boolean;
};

// A directory on the file system, which need not exist: its file:// URI,
// which ends in a slash, and its name.
export class Directory {
  readonly uri: string;

  // Asks the user for a directory, with a file dialog over the app's window:
  // the directory, or null if they cancelled. In a sandbox, the app can use
  // the directory the user chose, and all it has.
  static async pick(options: Omit<PickOptions, 'filters'> = {}): Promise<Directory | null> {
    const uris = await NativeFileSystem.open(dialogOptions(options), true, false);
    return uris == null ? null : new Directory(uris[0]);
  }

  // The directory at a file:// URI, or a Directory, then the names, or paths
  // relative to it, of the directories in it, as in
  // `new Directory(Paths.document, 'database')`.
  constructor(...uris: (string | Directory)[]) {
    this.uri = directoryUri(segmentsOf('Directory', uris));
  }

  // Its last segment, decoded.
  get name(): string {
    const segments = this.uri.split('/');
    return decodeURIComponent(segments[segments.length - 2] ?? '');
  }

  // The directory it is in, or itself for the root.
  get parent(): Directory {
    return new Directory(this.uri, '..');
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

  // The files and directories it has, sorted by name. Throws if it is
  // missing.
  list(): (File | Directory)[] {
    return NativeFileSystem.list(this.uri).map(entry =>
      entry.directory ? new Directory(entry.uri) : new File(entry.uri),
    );
  }

  // Deletes it, with all it has. Throws if it is missing.
  delete(): void {
    NativeFileSystem.remove(this.uri);
  }
}
