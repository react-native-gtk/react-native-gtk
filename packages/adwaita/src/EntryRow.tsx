import {type EntryProps} from '@react-native-gtk/gtk/components';
import {entryComponent} from '@react-native-gtk/gtk/entry';
import {TextInput} from 'react-native';

export type EntryRowProps = Omit<EntryProps, 'placeholder' | 'placeholderTextColor' | 'style'> & {
  // What the row is for, which shows where the text goes while it is empty, and
  // above the text once it is edited.
  title?: string;
};

// An AdwEntryRow: a row of a BoxedList that edits a line of text, with
// TextInput's props. Its title takes the place of a placeholder. GTK lays it
// out, in the boxed list, so it takes no style.
export function EntryRow({title, ...props}: EntryRowProps) {
  return <TextInput {...props} placeholder={title} {...entryComponent('AdwEntryRow')} />;
}

// An AdwPasswordEntryRow: an EntryRow that hides its text, with a button to
// show it and a warning while Caps Lock is on.
export function PasswordEntryRow({title, ...props}: EntryRowProps) {
  return (
    <TextInput
      {...props}
      placeholder={title}
      secureTextEntry
      {...entryComponent('AdwPasswordEntryRow')}
    />
  );
}
