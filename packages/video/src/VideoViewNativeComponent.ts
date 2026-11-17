import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The ID of the player it shows, or 0 for none.
  player?: CodegenTypes.WithDefault<CodegenTypes.Int32, 0>;
  contentFit?: CodegenTypes.WithDefault<'contain' | 'cover' | 'fill', 'contain'>;
}

// A player's frames, in a GtkPicture. The package's shadow node measures it
// as GTK does: its natural size, once its player has loaded, and its height
// for its width at its aspect ratio.
export default codegenNativeComponent<NativeProps>('RNGtkVideoView', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
