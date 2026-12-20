import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

// What the clipboard holds, as it changes.
export type Change = {
  hasString: boolean;
};

export interface Spec extends TurboModule {
  // Copies the text, which the app then holds on the clipboard.
  setString(text: string): void;
  // The clipboard's text, or null if it holds none. Rejects with GTK's
  // message if reading it fails.
  getString(): Promise<string | null>;
  // Whether the clipboard holds text, from the formats it offers.
  hasString(): Promise<boolean>;
  // What the clipboard holds, each time it changes, once JavaScript listens.
  readonly onChange: CodegenTypes.EventEmitter<Change>;
  // Says JavaScript listens, as each listener is added.
  startListening(): void;
}

// Not 'Clipboard', React Native's own deprecated module's name.
export default TurboModuleRegistry.getEnforcing<Spec>('RNGtkClipboard');
