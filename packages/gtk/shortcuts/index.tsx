import type {ViewProps} from 'react-native';

import GtkShortcuts from './ShortcutsNativeComponent';

export type ShortcutsProps = ViewProps & {
  // What each shortcut does, by its trigger, in GTK's syntax: '<Control>n',
  // '<Control><Shift>f', 'F5', '<Control>comma'.
  shortcuts: Readonly<Record<string, () => void>>;
  // 'window', by default: anywhere in the window, after what has the focus,
  // which handles its own keys first, as a text input does Ctrl+A. 'view':
  // only while the focus is in the view's children.
  scope?: 'window' | 'view';
};

// Keyboard shortcuts, as GTK's shortcut controllers have them, while the view
// is mounted: those of a screen go with it. A view, which lays its children
// out as any.
export function Shortcuts({shortcuts, ...props}: ShortcutsProps) {
  return (
    <GtkShortcuts
      {...props}
      triggers={Object.keys(shortcuts)}
      onShortcut={event => shortcuts[event.nativeEvent.trigger]?.()}
    />
  );
}
