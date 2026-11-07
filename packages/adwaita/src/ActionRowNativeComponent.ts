import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  title?: CodegenTypes.WithDefault<string, ''>;
  // A line below the title, which wraps.
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  // Whether a person can activate the row, which highlights it under the
  // pointer.
  activatable?: CodegenTypes.WithDefault<boolean, false>;
  // A person activated the row: a click, or Enter or Space while it has the
  // keyboard focus.
  onActivate?: CodegenTypes.DirectEventHandler<null>;
}

// An AdwActionRow, a row of a BoxedList: its children are slots, what it
// shows before its title ('prefix') and after it ('suffix'), any number.
export default codegenNativeComponent<NativeProps>('AdwActionRow') as HostComponent<NativeProps>;
