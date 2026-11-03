import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The name of an icon in the icon theme, shown large above the title.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  title?: CodegenTypes.WithDefault<string, ''>;
  // Text below the title, which wraps.
  description?: CodegenTypes.WithDefault<string, ''>;
}

// An AdwStatusPage: an icon, a title and a description, centered, for an
// empty state, with its child below them. Its one child is a view the
// package's component view puts in the status page's child slot. The
// package's shadow node keeps that child a view of its own.
export default codegenNativeComponent<NativeProps>('AdwStatusPage', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
