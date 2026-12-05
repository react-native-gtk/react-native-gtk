import {createElement, useState} from 'react';

import type {NativeProps} from '../components/context-menu/ContextMenuNativeComponent';
import {PopoverMenu} from './PopoverMenu';

// A view with a context menu, which a long press opens, as a finger's does,
// after what the view holds.
export default function GtkContextMenu({items = [], onSelect, children, ...props}: NativeProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    'GtkContextMenu',
    {...props, onLongPress: items.length > 0 ? () => setOpen(true) : undefined},
    children,
    open && <PopoverMenu items={items} onSelect={onSelect} onClose={() => setOpen(false)} />,
  );
}
