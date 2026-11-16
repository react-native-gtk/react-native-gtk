import {Directory} from './Directory';
import NativeFileSystem from './NativeFileSystem';
import {directoryUri, segmentsOf} from './uri';

// What info() tells of a file.
export type FileInfo = {
  // Its size, in bytes.
  size: number;
  // Its MIME type, guessed from its name, or application/octet-stream.
  type: string;
  // When it was last modified.
  modified: Date;
};

export type FileWriteOptions = {
  // Adds to the end of the file, rather than replacing what it has.
  append?: boolean;
};

export type FileCopyOptions = {
  // Replaces a file already there, rather than throwing.
  overwrite?: boolean;
};

// A file, which need not exist: its file:// URI, and its name. A File never
// changes: copy and move give the File they make.
export class File {
  readonly uri: string;

  // The file at a file:// URI, or in a Directory, then the names, or paths
  // relative to it, of the directories it is in, and its own, as in
  // `new File(Paths.document, 'notes', 'today.txt')`.
  constructor(...uris: (string | Directory)[]) {
    const segments = segmentsOf('File', uris);
    const name = segments.pop();
    if (name == null) {
      throw new TypeError('A File needs a name');
    }
    this.uri = `${directoryUri(segments)}${name}`;
  }

  // Its name, with its extension.
  get name(): string {
    return decodeURIComponent(this.uri.slice(this.uri.lastIndexOf('/') + 1));
  }

  // Its extension, with its dot, as ".txt", or "" without one.
  get extension(): string {
    const dot = this.name.lastIndexOf('.');
    return dot > 0 ? this.name.slice(dot) : '';
  }

  // The directory it is in.
  get parent(): Directory {
    return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/') + 1));
  }

  // Whether it exists, as anything but a directory.
  get exists(): boolean {
    return NativeFileSystem.fileExists(this.uri);
  }

  // Its size, type and when it was last modified, or null if it is missing.
  info(): FileInfo | null {
    const info = NativeFileSystem.info(this.uri);
    return info == null ? null : {...info, modified: new Date(info.modified)};
  }

  // What it has, as UTF-8 text.
  text(): Promise<string> {
    return NativeFileSystem.readText(this.uri);
  }

  // What it has, as bytes.
  async bytes(): Promise<Uint8Array> {
    return new Uint8Array((await NativeFileSystem.readBytes(this.uri)) as ArrayBuffer);
  }

  // Writes text, as UTF-8, or bytes to it, making it if it is missing. Throws
  // if the directory it is in is missing.
  write(content: string | Uint8Array, options: FileWriteOptions = {}): Promise<void> {
    const append = options.append === true;
    return typeof content === 'string'
      ? NativeFileSystem.writeText(this.uri, content, append)
      : NativeFileSystem.writeBytes(this.uri, content, append);
  }

  // Deletes it. Throws if it is missing.
  delete(): void {
    NativeFileSystem.remove(this.uri);
  }

  // Copies it to a file, or into a directory with the same name, and gives
  // the copy. Throws if a file is already there, unless `overwrite`.
  async copy(destination: File | Directory, options: FileCopyOptions = {}): Promise<File> {
    const to = this.destination(destination);
    await NativeFileSystem.copy(this.uri, to.uri, options.overwrite === true);
    return to;
  }

  // Moves it, as copy does, and gives the File it is now.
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
