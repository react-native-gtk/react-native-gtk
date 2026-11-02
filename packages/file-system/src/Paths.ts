import {Directory} from './Directory';
import NativeFileSystem from './NativeFileSystem';

const directories = NativeFileSystem.getConstants();

// The app's directories, as expo-file-system's Paths: its own, in the user's
// XDG base directories, named by its application ID, which exist when the
// app starts.
export class Paths {
  // Files the app keeps: its data directory, ~/.local/share/<application ID>
  // (in Flatpak, ~/.var/app/<application ID>/data/<application ID>).
  static get document(): Directory {
    return new Directory(directories.documentDirectory);
  }

  // Files the app can make again, which the user may delete: its cache
  // directory, ~/.cache/<application ID>.
  static get cache(): Directory {
    return new Directory(directories.cacheDirectory);
  }
}
