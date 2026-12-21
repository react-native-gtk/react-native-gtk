import {createElement} from 'react';

import type {NativeProps} from '../src/SearchBarNativeComponent';

// A GtkSearchBar: a search, its entry, a TextInput, while it shows, and
// nothing while it's hidden, as GTK hides what it holds.
export default function GtkSearchBar({searchMode = false, children, ...props}: NativeProps) {
  return createElement(
    'GtkSearchBar',
    {...props, accessible: true, role: 'search'},
    searchMode ? children : null,
  );
}
