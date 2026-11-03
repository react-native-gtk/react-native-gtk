import {codegenNativeComponent, type HostComponent, type ViewProps} from 'react-native';

export interface NativeProps extends ViewProps {}

// A boxed list, GNOME's list of rows in a rounded frame, as libadwaita makes
// one: a GtkListBox with the boxed-list style class, which selects nothing. Its
// children are its rows, such as EntryRow, which GTK lays out. The package's
// shadow node measures it as GTK does: as tall as its rows.
export default codegenNativeComponent<NativeProps>('AdwBoxedList', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
