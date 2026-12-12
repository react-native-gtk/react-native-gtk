import {Children, createElement, isValidElement, type ReactNode} from 'react';
import type {NativeSyntheticEvent} from 'react-native';

import {PopoverContent} from '../components/popover/PopoverContent';
import type {NativeProps} from '../components/popover/PopoverNativeComponent';

const event = {nativeEvent: {}} as NativeSyntheticEvent<{}>;

// Whether `child` is what a component shows in its popover.
export function isPopoverContent(child: ReactNode): boolean {
  return isValidElement(child) && child.type === PopoverContent;
}

// A GtkPopover, while it shows: a dialog of what it holds, named by what it
// points at, which Escape asks to close.
export function PopoverDialog({
  label,
  onRequestClose,
  children,
}: {
  label?: string;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  return createElement(
    'GtkPopover',
    {
      accessible: true,
      role: 'dialog',
      accessibilityLabel: label,
      onAccessibilityEscape: onRequestClose,
    },
    children,
  );
}

// A view with a popover: what it points at, then, while it's visible, the
// popover of its slot.
export default function GtkPopover({
  visible = false,
  onRequestClose,
  children,
  ...props
}: NativeProps) {
  const all = Children.toArray(children);
  const slot = all.find(isPopoverContent);
  return createElement(
    'GtkPopoverView',
    props,
    all.filter(child => child !== slot),
    visible && slot != null && (
      <PopoverDialog onRequestClose={() => onRequestClose?.(event)}>{slot}</PopoverDialog>
    ),
  );
}
