import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The name of an icon in the icon theme, shown large above the title.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  /** Its title. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** Text below the title, which wraps. */
  description?: CodegenTypes.WithDefault<string, ''>;
}

// An AdwStatusPage: an icon, a title and a description, centered, for an
// empty state, with its child below them, a slot ('child').
export default codegenNativeComponent<NativeProps>('AdwStatusPage') as HostComponent<NativeProps>;
