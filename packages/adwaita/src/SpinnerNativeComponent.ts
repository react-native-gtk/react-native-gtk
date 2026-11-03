import {codegenNativeComponent, type HostComponent, type ViewProps} from 'react-native';

export interface NativeProps extends ViewProps {}

// An AdwSpinner, libadwaita's spinner, for what takes a while. It spins while
// it shows; to stop it, stop rendering it. It is 16 pixels across, or as large
// as its style makes it, up to 64, as libadwaita draws it. The package's shadow
// node measures it as GTK does.
export default codegenNativeComponent<NativeProps>('AdwSpinner', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
