/**
 * @flow strict-local
 * @format
 */

import {__INTERNAL_VIEW_CONFIG} from './RCTSingelineTextInputNativeComponent';
import * as NativeComponentRegistry from '../../NativeComponent/NativeComponentRegistry';

const components: Map<string, any> = new Map();

// The native component a TextInput shows in rather than its bare editor, by
// its gtkEntryComponentName prop: one of GTK's entries, or an entry a package
// adds, such as libadwaita's entry rows, which the host's addEntry registers
// (rngtk/Entry.h). They take TextInput's props, as the host's
// TextInputComponentView shows them all.
export default function entryNativeComponent(name: string): any {
  let component = components.get(name);
  if (component == null) {
    component = NativeComponentRegistry.get<{...}>(name, () => ({
      ...__INTERNAL_VIEW_CONFIG,
      uiViewClassName: name,
    }));
    components.set(name, component);
  }
  return component;
}
