import type {ComponentRef, Ref} from 'react';
import {TextInput, type TextInputProps} from 'react-native';

export type EntryProps = Omit<TextInputProps, 'multiline' | 'numberOfLines'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

// What only TextInput's GTK variant reads.
const kind = (gtkEntryKind: string) => ({gtkEntryKind}) as object;

// A GtkEntry: a TextInput with the frame, height and text of the theme, with
// libadwaita as in GNOME's apps. `style` lays it out. For a design of your own,
// use TextInput, which has none of these.
export function Entry(props: EntryProps) {
  return <TextInput {...props} {...kind('entry')} />;
}

// A GtkSearchEntry: an Entry with a search icon, and a clear icon once it has
// text.
export function SearchEntry(props: EntryProps) {
  return <TextInput {...props} {...kind('search')} />;
}

// A GtkPasswordEntry: an Entry that hides its text, with an icon to show it and
// a warning while Caps Lock is on.
export function PasswordEntry(props: EntryProps) {
  return <TextInput {...props} secureTextEntry {...kind('password')} />;
}
