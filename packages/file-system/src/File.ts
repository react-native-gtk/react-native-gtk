import {Directory} from './Directory';
import NativeFileSystem from './NativeFileSystem';
import {directoryUri, segmentsOf} from './uri';

/** What {@link File.info} tells of a file. */
export type FileInfo = {
  /** Its size, in bytes. */
  size: number;
  /** Its MIME type, guessed from its name, or `application/octet-stream`. */
  type: string;
  /** When it was last modified. */
  modified: Date;
};

/** How {@link File.write} writes. */
export type FileWriteOptions = {
  /** Adds to the end of the file, rather than replacing what it has. */
  append?: boolean;
};

/** How {@link File.copy} and {@link File.move} treat a file already there. */
export type FileCopyOptions = {
  /** Replaces a file already there, rather than rejecting. */
  overwrite?: boolean;
};

/** What a file dialog shows, for {@link File.pick} and the others. */
export type PickOptions = {
  /** Its title, such as `'Open Image'`. Without one, GTK's own. */
  title?: string;
  /**
   * Its filters, the first of which it starts with: each a name, and the
   * `types` of files it shows, each a MIME type, such as `'image/*'`, or a
   * glob, such as `'*.md'`.
   */
  filters?: {name: string; types: string[]}[];
  /** The directory it starts in. Without one, the desktop's choice. */
  startIn?: Directory;
};

/** What {@link File.pickSave}'s file dialog shows. */
export type PickSaveOptions = PickOptions & {
  /** The name it suggests for the file. */
  name?: string;
};

// The options as the native module takes them.
export function dialogOptions({title, filters, startIn}: PickOptions) {
  return {title, filters, startIn: startIn?.uri};
}

/**
 * A file, which need not exist: its `file://` URI, and what it is. A `File`
 * never changes: `copy` and `move` give the `File` they make. What's quick to
 * answer, such as whether it exists, is synchronous; reading, writing and
 * copying run on a thread of their own, and give a promise.
 *
 * @example
 * ```tsx
 * const today = new File(Paths.document, 'notes', 'today.md');
 * await today.write('# Today\n');
 * const text = await today.text();
 * ```
 */
export class File {
  /** Its `file://` URI. */
  readonly uri: string;

  /**
   * Asks the user for a file to open, with the desktop's file dialog over
   * the app's window. In Flatpak, it's the FileChooser portal's, so the app
   * needs no access to the user's files: it can read and write the file the
   * user picks, and only that one. Keep the `File`, not a path you build, to
   * open it again while the app runs.
   *
   * @returns The file, or `null` if the user cancelled.
   */
  static async pick(options: PickOptions = {}): Promise<File | null> {
    const uris = await NativeFileSystem.open(dialogOptions(options), false, false);
    return uris == null ? null : new File(uris[0]);
  }

  /**
   * Asks the user for files to open, as {@link File.pick} does.
   *
   * @returns One or more files, or `null` if the user cancelled.
   */
  static async pickMany(options: PickOptions = {}): Promise<File[] | null> {
    const uris = await NativeFileSystem.open(dialogOptions(options), false, true);
    return uris == null ? null : uris.map(uri => new File(uri));
  }

  /**
   * Asks the user where to save a file, with a file dialog that suggests the
   * options' `name`. The dialog asks before the user picks a file that
   * exists.
   *
   * @returns The file to write, which need not exist yet, or `null` if the
   *   user cancelled.
   */
  static async pickSave(options: PickSaveOptions = {}): Promise<File | null> {
    const uri = await NativeFileSystem.save(dialogOptions(options), options.name ?? null);
    return uri == null ? null : new File(uri);
  }

  /**
   * The file at a `file://` URI, or in a `Directory`, then the names, or
   * paths relative to it, of the directories it's in, and its own, as in
   * `new File(Paths.document, 'notes', 'today.txt')`.
   */
  constructor(...uris: (string | Directory)[]) {
    const segments = segmentsOf('File', uris);
    const name = segments.pop();
    if (name == null) {
      throw new TypeError('A File needs a name');
    }
    this.uri = `${directoryUri(segments)}${name}`;
  }

  /** Its name, with its extension. */
  get name(): string {
    return decodeURIComponent(this.uri.slice(this.uri.lastIndexOf('/') + 1));
  }

  /** Its extension, with its dot, such as `'.txt'`, or `''` without one. */
  get extension(): string {
    const dot = this.name.lastIndexOf('.');
    return dot > 0 ? this.name.slice(dot) : '';
  }

  /** The directory it's in. */
  get parent(): Directory {
    return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/') + 1));
  }

  /** Whether it exists, as anything but a directory. */
  get exists(): boolean {
    return NativeFileSystem.fileExists(this.uri);
  }

  /** Its size, its type and when it was last modified, or `null` if it's missing. */
  info(): FileInfo | null {
    const info = NativeFileSystem.info(this.uri);
    return info == null ? null : {...info, modified: new Date(info.modified)};
  }

  /** What it has, as UTF-8 text. Rejects bytes that aren't. */
  text(): Promise<string> {
    return NativeFileSystem.readText(this.uri);
  }

  /** What it has, as bytes. */
  async bytes(): Promise<Uint8Array> {
    return new Uint8Array((await NativeFileSystem.readBytes(this.uri)) as ArrayBuffer);
  }

  /**
   * Writes text, as UTF-8, or bytes to it, making it if it's missing. It
   * replaces what the file had all at once, so a reader never sees half of
   * it, unless the options' `append` adds to its end. Rejects if the
   * directory it's in is missing.
   *
   * What the app writes as its window closes, once `AppState` says it's in
   * the `background`, is written before the app ends.
   */
  write(content: string | Uint8Array, options: FileWriteOptions = {}): Promise<void> {
    const append = options.append === true;
    return typeof content === 'string'
      ? NativeFileSystem.writeText(this.uri, content, append)
      : NativeFileSystem.writeBytes(this.uri, content, append);
  }

  /** Deletes it. Throws if it's missing. */
  delete(): void {
    NativeFileSystem.remove(this.uri);
  }

  /**
   * Copies it to a file, or into a directory, with the same name. Rejects if
   * a file is already there, unless the options' `overwrite`.
   *
   * @returns The copy.
   */
  async copy(destination: File | Directory, options: FileCopyOptions = {}): Promise<File> {
    const to = this.destination(destination);
    await NativeFileSystem.copy(this.uri, to.uri, options.overwrite === true);
    return to;
  }

  /**
   * Moves it, as {@link File.copy} copies it.
   *
   * @returns The file it is now.
   */
  async move(destination: File | Directory, options: FileCopyOptions = {}): Promise<File> {
    const to = this.destination(destination);
    await NativeFileSystem.move(this.uri, to.uri, options.overwrite === true);
    return to;
  }

  private destination(destination: File | Directory): File {
    return destination instanceof File
      ? destination
      : new File(`${destination.uri}${this.uri.slice(this.uri.lastIndexOf('/') + 1)}`);
  }
}
