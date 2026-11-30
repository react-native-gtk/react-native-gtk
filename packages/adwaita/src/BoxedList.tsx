import {ListBox, type ListBoxProps} from '@react-native-gtk/gtk/components';

export type BoxedListProps = Omit<ListBoxProps, 'appearance'>;

// A boxed list, GNOME's list of rows in a rounded frame, as libadwaita makes
// one: a ListBox in its boxed-list style, which selects nothing unless its
// selectionMode says so. Its children are its rows, such as EntryRow and
// ListBoxRow, which GTK lays out, and it is as tall as they are.
export function BoxedList({selectionMode = 'none', ...props}: BoxedListProps) {
  return <ListBox {...props} appearance="boxed-list" selectionMode={selectionMode} />;
}
