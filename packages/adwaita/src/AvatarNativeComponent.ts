import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ImageSource,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** Its width and height, in pixels. */
  size?: CodegenTypes.WithDefault<CodegenTypes.Int32, 32>;
  /**
   * The name of who or what it shows, whose initials it shows, and which
   * picks its color.
   */
  text?: CodegenTypes.WithDefault<string, ''>;
  /** Whether it shows the initials of `text`, rather than an icon. */
  showInitials?: CodegenTypes.WithDefault<boolean, false>;
  // The name of an icon in the icon theme, which it shows without initials.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  // A picture it shows instead, cropped to a circle, once it has loaded, which
  // the host loads as an Image's.
  image?: ImageSource;
}

// An AdwAvatar. The package's shadow node measures it as GTK does, at its
// size.
export default codegenNativeComponent<NativeProps>('AdwAvatar', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
