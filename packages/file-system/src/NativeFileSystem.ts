import {type TurboModule, TurboModuleRegistry} from 'react-native';

// The app's directories, as file:// URIs ending in a slash.
export type Directories = {
  // The app's data directory (Paths.document).
  documentDirectory: string;
  // The app's cache directory (Paths.cache).
  cacheDirectory: string;
};

// What File.info gives of a file.
export type FileInfo = {
  // Its size, in bytes.
  size: number;
  // Its MIME type, from its name, or application/octet-stream.
  type: string;
  // When it was last modified, in milliseconds since the epoch.
  modified: number;
};

// What a directory has in it.
export type Entry = {
  // Its file:// URI, without a slash at the end.
  uri: string;
  // Whether it is a directory.
  directory: boolean;
};

// A filter of a file dialog: its name, and the files it shows, each a MIME
// type, "image/*", or a glob, "*.md".
export type FileFilter = {
  name: string;
  types: string[];
};

// What a file dialog shows: its title, its filters, the first of which it
// starts with, and the directory it starts in, as a file:// URI.
export type DialogOptions = {
  title?: string;
  filters?: FileFilter[];
  startIn?: string;
};

// The URIs it takes are file:// URIs. The synchronous methods block the
// JavaScript thread, so they only do what is quick; those that read or write
// what is in files, or copy them, run on a thread of their own.
export interface Spec extends TurboModule {
  readonly getConstants: () => Directories;
  // Whether a directory is at the URI.
  directoryExists(uri: string): boolean;
  // Whether a file, anything but a directory, is at the URI.
  fileExists(uri: string): boolean;
  // Makes the directory at the URI, and the directories it is in with
  // intermediates. Throws if it cannot, or if anything is already there.
  createDirectory(uri: string, intermediates: boolean): void;
  // The file at the URI, or null if there is no file there.
  info(uri: string): FileInfo | null;
  // What the directory at the URI has in it, sorted by name.
  list(uri: string): Entry[];
  // Deletes the file, or the directory and all it has in it, at the URI.
  remove(uri: string): void;
  readText(uri: string): Promise<string>;
  // Its bytes, as an ArrayBuffer.
  readBytes(uri: string): Promise<Object>;
  writeText(uri: string, text: string, append: boolean): Promise<void>;
  // Writes the bytes a Uint8Array has.
  writeBytes(uri: string, bytes: Object, append: boolean): Promise<void>;
  // Copies, or moves, the file at one URI to another, which must be free
  // unless overwrite.
  copy(from: string, to: string, overwrite: boolean): Promise<void>;
  move(from: string, to: string, overwrite: boolean): Promise<void>;
  // Asks the user for files, or directories, to open, several with
  // multiple, with a file dialog over the app's window: their URIs, or null
  // if the user cancelled.
  open(options: DialogOptions, directory: boolean, multiple: boolean): Promise<string[] | null>;
  // Asks the user where to save a file, suggesting a name: its URI, or null
  // if the user cancelled.
  save(options: DialogOptions, name: string | null): Promise<string | null>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('FileSystem');
