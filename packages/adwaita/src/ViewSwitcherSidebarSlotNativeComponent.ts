import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // Where the sidebar shows it: above its rows or below them. It does not
  // change.
  slot?: CodegenTypes.WithDefault<'prefix' | 'suffix', 'prefix'>;
}

// What a view switcher sidebar shows besides its rows: one view, which lays
// out its children, as wide as the sidebar gives it, and as tall as they are.
// The package's shadow node takes the width GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwViewSwitcherSidebarSlot', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
