import {createContext, createElement, useEffect, useRef} from 'react';
import type {NativeSyntheticEvent} from 'react-native';

import type {NativeProps} from '../src/DialogNativeComponent';
import {PageContext} from './Navigation';

// What a header bar in a dialog shows: the dialog's title, and its close
// button, which asks to close it.
export const DialogContext = createContext<{title: string; close: () => void} | null>(null);

const event = {nativeEvent: {}} as NativeSyntheticEvent<{}>;

// An AdwDialog: while it's visible, a dialog named by its title, with what it
// holds, which Escape, and its header bar's close button, ask to close. It
// has closed once it's no longer visible.
export default function AdwDialog({
  visible = true,
  title,
  onRequestClose,
  onDismiss,
  children,
  ...props
}: NativeProps) {
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (wasVisible.current && !visible) {
      onDismiss?.(event);
    }
    wasVisible.current = visible;
  }, [visible, onDismiss]);
  if (!visible) {
    return createElement('AdwDialog', props);
  }
  const requestClose = () => onRequestClose?.(event);
  return createElement(
    'AdwDialog',
    {
      ...props,
      title,
      accessible: true,
      role: 'dialog',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      onAccessibilityEscape: requestClose,
    },
    <DialogContext value={{title: title ?? '', close: requestClose}}>
      <PageContext value={null}>{children}</PageContext>
    </DialogContext>,
  );
}
