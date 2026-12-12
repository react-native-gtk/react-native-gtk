import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** Its title, a heading above its rows. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** Text below the title, which wraps. */
  description?: CodegenTypes.WithDefault<string, ''>;
  /** Whether its rows are cards apart from each other, rather than one list. */
  separateRows?: CodegenTypes.WithDefault<boolean, false>;
}

// An AdwPreferencesGroup: its children are its rows, which its list holds, and
// slots, what it shows at the end of its header ('header-suffix') and below its
// rows ('footer'). A preferences page holds it in its view's place. The
// package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwPreferencesGroup', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
