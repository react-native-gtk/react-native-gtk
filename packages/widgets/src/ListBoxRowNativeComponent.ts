import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ExtentChangeEvent = Readonly<{
  offset: CodegenTypes.Double;
  length: CodegenTypes.Double;
}>;

export interface NativeProps extends ViewProps {
  selected?: CodegenTypes.WithDefault<boolean, false>;
  selectable?: CodegenTypes.WithDefault<boolean, true>;
  activatable?: CodegenTypes.WithDefault<boolean, true>;
  // A person selected the row.
  onSelect?: CodegenTypes.DirectEventHandler<null>;
  // A person activated the row: a click, or Enter while it has the focus.
  onActivate?: CodegenTypes.DirectEventHandler<null>;
  // Where the row is in what holds its list, its margins included, as a
  // FlatList's cell lays out.
  onExtentChange?: CodegenTypes.DirectEventHandler<ExtentChangeEvent>;
  // The keyboard focus went into the row.
  onFocusEnter?: CodegenTypes.DirectEventHandler<null>;
}

// A GtkListBoxRow, whose child is a slot ('child'). The package's shadow node
// lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('GtkListBoxRow', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
