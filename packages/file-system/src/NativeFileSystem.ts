import {type TurboModule, TurboModuleRegistry} from 'react-native';

// The app's directories, as file:// URIs ending in a slash, as
// expo-file-system's native module gives them.
export type Directories = {
  // The app's data directory (Paths.document).
  documentDirectory: string;
  // The app's cache directory (Paths.cache).
  cacheDirectory: string;
};

export interface Spec extends TurboModule {
  readonly getConstants: () => Directories;
  // Whether a directory is at the URI.
  directoryExists(uri: string): boolean;
  // Makes the directory at the URI, and the directories it is in with
  // intermediates. Throws if it cannot, or if anything is already there.
  createDirectory(uri: string, intermediates: boolean): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('FileSystem');
