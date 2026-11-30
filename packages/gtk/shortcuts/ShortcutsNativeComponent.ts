import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ShortcutEvent = Readonly<{trigger: string}>;

export interface NativeProps extends ViewProps {
  // Each shortcut's trigger, in GTK's syntax, such as '<Control>n'.
  triggers?: ReadonlyArray<string>;
  // 'window': anywhere in the window, as GTK's global shortcuts. 'view':
  // only while the focus is in the view.
  scope?: CodegenTypes.WithDefault<'window' | 'view', 'window'>;
  // A person pressed the shortcut `trigger`, as the prop gives it.
  onShortcut?: CodegenTypes.DirectEventHandler<ShortcutEvent>;
}

// A view with a GtkShortcutController of its triggers.
export default codegenNativeComponent<NativeProps>('GtkShortcuts') as HostComponent<NativeProps>;
