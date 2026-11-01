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
