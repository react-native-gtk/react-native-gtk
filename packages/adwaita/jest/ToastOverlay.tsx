import {
  createElement,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {type NativeSyntheticEvent, Pressable, Text, View} from 'react-native';

import type {NativeProps, ToastEvent} from '../src/ToastOverlayNativeComponent';

type Toast = {
  id: number;
  title: string;
  buttonLabel: string;
  highPriority: boolean;
  timeout: number;
};

// What the overlay's commands reach, as its ref.
type Handle = {
  addToast: (
    id: number,
    title: string,
    buttonLabel: string,
    highPriority: boolean,
    timeout: number,
  ) => void;
  dismissToast: (id: number) => void;
};

function event(id: number) {
  return {nativeEvent: {id}} as NativeSyntheticEvent<ToastEvent>;
}

// An AdwToastOverlay: what it holds, then the toast that shows, an alert
// named by its title, with its button, named by its label without the
// mnemonic's underscore, and its Dismiss button. A high-priority toast shows
// at once, ahead of the one that showed; the others wait their turn. A toast
// goes after its timeout, or once a button of its is pressed.
export function AdwToastOverlay({
  ref,
  onToastButtonPress,
  onToastDismiss,
  children,
  ...props
}: NativeProps & {ref?: Ref<Handle>}) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  // The toasts as the commands left them, before React renders them.
  const queue = useRef<Toast[]>([]);
  const update = (next: Toast[]) => {
    queue.current = next;
    setToasts(next);
  };
  const dismiss = (id: number) => {
    if (queue.current.some(toast => toast.id === id)) {
      update(queue.current.filter(toast => toast.id !== id));
      onToastDismiss?.(event(id));
    }
  };
  useImperativeHandle(ref, () => ({
    addToast(id, title, buttonLabel, highPriority, timeout) {
      const toast = {id, title, buttonLabel, highPriority, timeout};
      update(toast.highPriority ? [toast, ...queue.current] : [...queue.current, toast]);
    },
    dismissToast: dismiss,
  }));
  const shown = toasts[0];
  const timedOut = useEffectEvent(dismiss);
  useEffect(() => {
    if (shown == null || shown.timeout === 0) {
      return;
    }
    const timer = setTimeout(() => timedOut(shown.id), shown.timeout * 1000);
    return () => clearTimeout(timer);
  }, [shown]);
  return createElement(
    'AdwToastOverlay',
    props,
    children,
    shown != null && (
      <View key={shown.id} accessible role="alert" accessibilityLabel={shown.title}>
        <Text>{shown.title}</Text>
        {shown.buttonLabel !== '' && (
          <Pressable
            role="button"
            onPress={() => {
              onToastButtonPress?.(event(shown.id));
              dismiss(shown.id);
            }}>
            <Text>{shown.buttonLabel.replace(/_(.)/g, '$1')}</Text>
          </Pressable>
        )}
        <Pressable role="button" accessibilityLabel="Dismiss" onPress={() => dismiss(shown.id)} />
      </View>
    ),
  );
}

// The overlay's commands, which reach its ref.
export const ToastOverlayCommands = {
  addToast(ref: Handle, ...toast: Parameters<Handle['addToast']>) {
    ref.addToast(...toast);
  },
  dismissToast(ref: Handle, id: number) {
    ref.dismissToast(id);
  },
};
