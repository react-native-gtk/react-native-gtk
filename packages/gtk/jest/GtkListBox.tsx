import {createContext, createElement} from 'react';

import type {NativeProps} from '../components/list-box/ListBoxNativeComponent';

// The selection mode of the list a row is in.
export const SelectionModeContext = createContext('single');

// A GtkListBox: a list of rows, which say which are selected.
export default function GtkListBox({selectionMode, ...props}: NativeProps) {
  return (
    <SelectionModeContext value={selectionMode ?? 'single'}>
      {createElement('GtkListBox', {...props, selectionMode, accessible: true, role: 'list'})}
    </SelectionModeContext>
  );
}
