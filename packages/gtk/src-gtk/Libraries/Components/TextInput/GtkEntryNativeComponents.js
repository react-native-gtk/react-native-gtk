/**
 * @flow strict-local
 * @format
 */

import {__INTERNAL_VIEW_CONFIG} from './RCTSingelineTextInputNativeComponent';
import * as NativeComponentRegistry from '../../NativeComponent/NativeComponentRegistry';

function entry(name: string): any {
  return NativeComponentRegistry.get<{...}>(name, () => ({
    ...__INTERNAL_VIEW_CONFIG,
    uiViewClassName: name,
  }));
}

// The GTK widgets a TextInput can show rather than its bare editor, by its
// gtkEntryKind prop. They take TextInput's props, as the host's
// TextInputComponentView shows them all.
export default {
  entry: entry('GtkEntry'),
  search: entry('GtkSearchEntry'),
  password: entry('GtkPasswordEntry'),
};
