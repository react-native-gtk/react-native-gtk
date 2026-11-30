import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // Which of its container's slots it fills, such as a header bar's 'start'.
  name?: CodegenTypes.WithDefault<string, ''>;
}

// A slot of a component's GTK widget. The host's shadow node lays it out at
// the size GTK gives it.
export default codegenNativeComponent<NativeProps>('GtkSlot', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
