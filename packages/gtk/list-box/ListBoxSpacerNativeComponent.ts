import {codegenNativeComponent, type HostComponent, type ViewProps} from 'react-native';

export interface NativeProps extends ViewProps {}

// A row of a GtkListBox the theme leaves alone, which no one can focus, select
// or activate, for what a FlatList shows between its items' rows. Its child is
// a slot ('child').
export default codegenNativeComponent<NativeProps>('GtkListBoxSpacer', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
