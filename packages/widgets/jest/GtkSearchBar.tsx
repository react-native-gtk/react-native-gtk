import {createElement} from 'react';

import type {NativeProps} from '../src/SearchBarNativeComponent';

// A GtkSearchBar: a search that holds its entry, a TextInput, while it shows,
// and nothing while it's hidden, as GTK hides what it holds. A person opens
// and closes it on their own only by typing in the window or pressing
// Escape, which tests don't, so it reports nothing.
export default function GtkSearchBar({searchMode = false, children, ...props}: NativeProps) {
  return createElement(
    'GtkSearchBar',
    {...props, accessible: true, role: 'search'},
    searchMode ? children : null,
  );
}
