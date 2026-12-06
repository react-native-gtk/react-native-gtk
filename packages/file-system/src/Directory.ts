import {dialogOptions, File, type PickOptions} from './File';
import NativeFileSystem from './NativeFileSystem';
import {directoryUri, segmentsOf} from './uri';

/** How {@link Directory.create} makes a directory. */
export type DirectoryCreateOptions = {
  /** Makes the directories it's in too, if they're missing. */
  intermediates?: boolean;
  /** Does nothing if the directory already exists, rather than throwing. */
  idempotent?: boolean;
};

/**
 * A directory, which need not exist: its `file://` URI, and what it has. A
 * `Directory` never changes.
 *
 * @example
 * ```tsx
 * const notes = new Directory(Paths.document, 'notes');
 * notes.create({idempotent: true});
 * const files = notes.list();
 * ```
 */
export class Directory {
  /**
   * Its `file://` URI, which ends in a slash. A library that takes a path,
   * such as a database's, gets it with
   * `decodeURIComponent(directory.uri.slice('file://'.length))`.
   */
  readonly uri: string;

  /**
   * Asks the user for a directory, with the desktop's file dialog over the
   * app's window. In Flatpak, the app can use the directory the user picks,
   * and all it has.
   *
   * @returns The directory, or `null` if the user cancelled.
   */
  static async pick(options: Omit<PickOptions, 'filters'> = {}): Promise<Directory | null> {
    const uris = await NativeFileSystem.open(dialogOptions(options), true, false);
    return uris == null ? null : new Directory(uris[0]);
  }

  /**
   * The directory at a `file://` URI, or in a `Directory`, then the names,
   * or paths relative to it, of the directories in it, as in
   * `new Directory(Paths.document, 'database')`.
   */
  constructor(...uris: (string | Directory)[]) {
    this.uri = directoryUri(segmentsOf('Directory', uris));
  }

  /** Its name. */
  get name(): string {
    const segments = this.uri.split('/');
    return decodeURIComponent(segments[segments.length - 2] ?? '');
  }

  /** The directory it's in, or itself for the root. */
  get parent(): Directory {
    return new Directory(this.uri, '..');
  }

  /** Whether it exists, as a directory. */
  get exists(): boolean {
    return NativeFileSystem.directoryExists(this.uri);
  }

  /**
   * Makes it. Throws if anything is already there, unless the options'
   * `idempotent` and that's a directory, or if the directory it's in is
   * missing, unless `intermediates`.
   */
  create(options: DirectoryCreateOptions = {}): void {
    if (options.idempotent === true && this.exists) {
      return;
    }
    NativeFileSystem.createDirectory(this.uri, options.intermediates === true);
  }

  /**
   * The files and directories it has, sorted by name, with numbers in
   * order: `page2` before `page10`. Throws if it's missing.
   */
  list(): (File | Directory)[] {
    return NativeFileSystem.list(this.uri).map(entry =>
      entry.directory ? new Directory(entry.uri) : new File(entry.uri),
    );
  }

  /** Deletes it, with all it has. Throws if it's missing. */
  delete(): void {
    NativeFileSystem.remove(this.uri);
  }
}
