import {Directory} from './Directory';
import NativeFileSystem from './NativeFileSystem';

const directories = NativeFileSystem.getConstants();

/**
 * The app's directories: its own, in the user's XDG base directories, as
 * GNOME's apps keep their files, named by its application ID, or its name
 * without one. They exist when the app starts. A native package finds them
 * with `rngtk::appDataDirectory()` and `rngtk::appCacheDirectory()`.
 *
 * @example
 * ```tsx
 * const draft = new File(Paths.document, 'draft.md');
 * const thumbnails = new Directory(Paths.cache, 'thumbnails');
 * ```
 */
export class Paths {
  private constructor() {}

  /**
   * Files the app keeps: its data directory,
   * `~/.local/share/<application ID>`. In Flatpak, the base directories are
   * the app's own: `~/.var/app/<application ID>/data/<application ID>`.
   */
  static get document(): Directory {
    return new Directory(directories.documentDirectory);
  }

  /**
   * Files the app can make again, which the user may delete: its cache
   * directory, `~/.cache/<application ID>`.
   */
  static get cache(): Directory {
    return new Directory(directories.cacheDirectory);
  }
}
