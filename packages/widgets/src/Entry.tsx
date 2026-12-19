import type {ComponentRef, Ref} from 'react';
import {TextInput, type TextInputProps} from 'react-native';

import {entryComponent} from '@react-native-gtk/gtk/entry';

/** {@link Entry}'s props. */
export type EntryProps = Omit<TextInputProps, 'multiline' | 'numberOfLines'> & {
  /** A ref to its `TextInput`, for `focus()`, `blur()` and `clear()`. */
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * A text field of the theme, GTK's `GtkEntry`: a `TextInput` with the frame,
 * height and text of the theme, libadwaita's, as in GNOME's apps. It takes
 * `TextInput`'s props and methods, except `multiline`, and works the same,
 * controlled or not. Its `style` lays it out, and `color` and the font props
 * have no effect. For a design of your own, use `TextInput`, which has none
 * of these.
 *
 * @example
 * ```tsx
 * <Entry value={name} onChangeText={setName} placeholder="Name" style={{width: 300}} />
 * <SearchEntry value={query} onChangeText={setQuery} placeholder="Search Albums" />
 * <PasswordEntry value={password} onChangeText={setPassword} />
 * ```
 */
export function Entry(props: EntryProps) {
  return <TextInput {...props} {...entryComponent('GtkEntry')} />;
}

/**
 * An {@link Entry} for searching, GTK's `GtkSearchEntry`, with a search icon,
 * and a clear icon once it has text.
 */
export function SearchEntry(props: EntryProps) {
  return <TextInput {...props} {...entryComponent('GtkSearchEntry')} />;
}

/**
 * An {@link Entry} that hides its text, GTK's `GtkPasswordEntry`, with an
 * icon that shows it, and a warning while Caps Lock is on.
 */
export function PasswordEntry(props: EntryProps) {
  return <TextInput {...props} secureTextEntry {...entryComponent('GtkPasswordEntry')} />;
}
