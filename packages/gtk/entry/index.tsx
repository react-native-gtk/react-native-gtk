import type {ComponentRef, Ref} from 'react';
import {TextInput, type TextInputProps} from 'react-native';

export type EntryProps = Omit<TextInputProps, 'multiline' | 'numberOfLines'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

// The props that show a TextInput in the entry the host registered as
// `componentName` with addEntry (<rngtk/Entry.h>), rather than in its bare
// editor: one of GTK's, or a package's, such as libadwaita's entry rows. Only
// TextInput's GTK variant reads them.
export function entryComponent(componentName: string): object {
  return {gtkEntryComponentName: componentName};
}

// A GtkEntry: a TextInput with the frame, height and text of the theme, with
// libadwaita as in GNOME's apps. `style` lays it out. For a design of your own,
// use TextInput, which has none of these.
export function Entry(props: EntryProps) {
  return <TextInput {...props} {...entryComponent('GtkEntry')} />;
}

// A GtkSearchEntry: an Entry with a search icon, and a clear icon once it has
// text.
export function SearchEntry(props: EntryProps) {
  return <TextInput {...props} {...entryComponent('GtkSearchEntry')} />;
}

// A GtkPasswordEntry: an Entry that hides its text, with an icon to show it and
// a warning while Caps Lock is on.
export function PasswordEntry(props: EntryProps) {
  return <TextInput {...props} secureTextEntry {...entryComponent('GtkPasswordEntry')} />;
}
