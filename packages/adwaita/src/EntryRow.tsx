import {type EntryProps} from '@react-native-gtk/gtk/components';
import {entryComponent} from '@react-native-gtk/gtk/entry';
import {TextInput} from 'react-native';

/** {@link EntryRow}'s props. */
export type EntryRowProps = Omit<EntryProps, 'placeholder' | 'placeholderTextColor' | 'style'> & {
  /**
   * What the row is for, which shows where the text goes while it's empty,
   * and above the text once it's edited, in place of a placeholder.
   */
  title?: string;
};

/**
 * A row of a {@link BoxedList} that edits a line of text, libadwaita's
 * `AdwEntryRow`, with `TextInput`'s props. Its title takes the place of a
 * placeholder. GTK lays it out in the boxed list, so it takes no style.
 *
 * @example
 * ```tsx
 * <BoxedList>
 *   <EntryRow title="Name" value={name} onChangeText={setName} />
 *   <PasswordEntryRow title="Password" value={password} onChangeText={setPassword} />
 * </BoxedList>
 * ```
 */
export function EntryRow({title, ...props}: EntryRowProps) {
  return <TextInput {...props} placeholder={title} {...entryComponent('AdwEntryRow')} />;
}

/**
 * An {@link EntryRow} that hides its text, libadwaita's
 * `AdwPasswordEntryRow`, with a button that shows it, and a warning while Caps
 * Lock is on.
 */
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
