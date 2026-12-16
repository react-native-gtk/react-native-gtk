import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // What it reports, as plain text.
  title?: CodegenTypes.WithDefault<string, ''>;
  // Its button's label, or none for no button.
  buttonLabel?: CodegenTypes.WithDefault<string, ''>;
  // Whether it shows: a change slides it in or out, as libadwaita animates it.
  revealed?: CodegenTypes.WithDefault<boolean, true>;
  // A person pressed its button.
  onButtonPress?: CodegenTypes.DirectEventHandler<null>;
}

// An AdwBanner, a strip that reports a lasting state, with a button. The
// package's shadow node measures it as GTK does, as tall as it shows while it
// slides, or at the size GTK gives it, as a toolbar view's top bar.
export default codegenNativeComponent<NativeProps>('AdwBanner', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
