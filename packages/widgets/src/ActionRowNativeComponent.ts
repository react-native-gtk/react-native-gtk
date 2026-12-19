import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** The row's title. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** A line below the title, which wraps. */
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  /**
   * `'property'` shows the subtitle as the row's value, with the title above
   * it as its name, smaller and dimmed, as libadwaita's property rows do.
   */
  appearance?: CodegenTypes.WithDefault<'default' | 'property', 'default'>;
  // Whether a person can activate the row, which highlights it under the
  // pointer.
  activatable?: CodegenTypes.WithDefault<boolean, false>;
  // A person activated the row: a click, or Enter or Space while it has the
  // keyboard focus.
  onActivate?: CodegenTypes.DirectEventHandler<null>;
}

// An AdwActionRow, a row of a BoxedList: its children are slots, what it
// shows before its title ('prefix') and after it ('suffix'), any number. The
// package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwActionRow', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
