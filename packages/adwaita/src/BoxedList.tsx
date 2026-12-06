import {ListBox, type ListBoxProps} from '@react-native-gtk/gtk/components';

/** {@link BoxedList}'s props. */
export type BoxedListProps = Omit<ListBoxProps, 'appearance'>;

/**
 * GNOME's list of rows in a rounded frame, as libadwaita styles one: a
 * `ListBox` in its boxed-list style, which selects nothing unless its
 * `selectionMode` says so. Its children are its rows, such as
 * {@link ActionRow}, {@link EntryRow}, {@link SwitchRow} and `ListBoxRow`,
 * which GTK lays out, and it's as tall as they are.
 *
 * @example
 * ```tsx
 * <BoxedList>
 *   <EntryRow title="Name" value={name} onChangeText={setName} />
 *   <SwitchRow title="Show Status" value={shown} onValueChange={setShown} />
 * </BoxedList>
 * ```
 */
export function BoxedList({selectionMode = 'none', ...props}: BoxedListProps) {
  return <ListBox {...props} appearance="boxed-list" selectionMode={selectionMode} />;
}
