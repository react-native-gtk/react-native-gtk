import type {ViewProps} from 'react-native';

import GtkShortcuts from './ShortcutsNativeComponent';

/** {@link Shortcuts}'s props. */
export type ShortcutsProps = ViewProps & {
  /**
   * What each shortcut does, by its trigger, in GTK's syntax: a key's name,
   * after its modifiers, `<Control>`, `<Shift>`, `<Alt>` and `<Super>`, as
   * `'<Control>n'`, `'<Control><Shift>f'`, `'<Control>comma'` or `'F5'`. A
   * trigger GTK can't read does nothing, with a warning in the log.
   */
  shortcuts: Readonly<Record<string, () => void>>;
  /**
   * Where its shortcuts work: anywhere in the window (`'window'`), after
   * what has the keyboard focus, which handles its own keys first, as a
   * `TextInput` does Ctrl+A, or only while the focus is in the view's
   * children (`'view'`). A `TextInput` with `undoEnabled={false}` leaves
   * Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y to them.
   *
   * @default 'window'
   */
  scope?: 'window' | 'view';
};

/**
 * Keyboard shortcuts, while it's mounted, as GTK's shortcut controllers have
 * them: a screen's go with it. It's a view, which lays its children out as
 * any. While a `Modal` shows, only the shortcuts in it work.
 *
 * @example
 * ```tsx
 * <Shortcuts shortcuts={{'<Control>n': newNote, '<Control>f': () => setSearching(true)}}>
 *   <NoteList />
 * </Shortcuts>
 *
 * <Shortcuts scope="view" shortcuts={{'<Control>Return': send}}>
 *   <TextInput multiline value={draft} onChangeText={setDraft} />
 * </Shortcuts>
 * ```
 */
export function Shortcuts({shortcuts, ...props}: ShortcutsProps) {
  return (
    <GtkShortcuts
      {...props}
      triggers={Object.keys(shortcuts)}
      onShortcut={event => shortcuts[event.nativeEvent.trigger]?.()}
    />
  );
}
