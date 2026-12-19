import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** Text above its groups, which wraps. */
  description?: CodegenTypes.WithDefault<string, ''>;
  /** Whether the description is centered, rather than at the start. */
  descriptionCentered?: CodegenTypes.WithDefault<boolean, false>;
}

// An AdwPreferencesPage: its children are its groups, which it holds in their
// views' place, one below the other, in a column it scrolls.
export default codegenNativeComponent<NativeProps>(
  'AdwPreferencesPage',
) as HostComponent<NativeProps>;
