import {createElement} from 'react';

import type {NativeProps} from '../shortcuts/ShortcutsNativeComponent';

// A view whose shortcuts a person perceives only by pressing them: a test
// presses one with fireEvent(view, 'shortcut', {nativeEvent: {trigger}}).
export default function GtkShortcuts(props: NativeProps) {
  return createElement('GtkShortcuts', props);
}
