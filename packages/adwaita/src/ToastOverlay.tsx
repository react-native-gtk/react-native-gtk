import {Slot} from '@react-native-gtk/gtk/slot';
import {
  createContext,
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {StyleSheet, type ViewProps} from 'react-native';

import ToastOverlayNativeComponent, {Commands} from './ToastOverlayNativeComponent';

/** A toast that {@link ToastOverlayHandle}'s `addToast` shows. */
export type ToastOptions = {
  /** What it says, such as `'Note deleted'`. */
  title: string;
  /**
   * The label of its button, such as `'Undo'`. Without one, it has none. An
   * underscore before a letter makes the letter the button's mnemonic, as in
   * libadwaita.
   */
  buttonLabel?: string;
  /** Called when its button is pressed, which then dismisses it. */
  onButtonPress?: () => void;
  /**
   * `'high'` shows it at once, ahead of the toast that shows, which waits
   * for it. A `'normal'` toast waits for those shown and queued before it.
   *
   * @default 'normal'
   */
  priority?: 'normal' | 'high';
  /**
   * How long it shows, in whole seconds, rounded up, while the pointer, a
   * finger and the keyboard focus aren't on it, or 0 to show it until it's
   * dismissed.
   *
   * @default 5
   */
  timeout?: number;
  /**
   * Called once it's dismissed: it timed out, a person closed it or pressed
   * its button, {@link Toast}'s `dismiss()` dismissed it, or the overlay
   * went. It's the moment to finish what its button would have undone, such
   * as deleting a note for good.
   */
  onDismiss?: () => void;
};

/** A toast that {@link ToastOverlayHandle}'s `addToast` showed or queued. */
export type Toast = {
  /** Dismisses it, whether it shows or waits. */
  dismiss: () => void;
};

/** What {@link useToastOverlay}, and a {@link ToastOverlay}'s ref, give. */
export type ToastOverlayHandle = {
  /** Shows a toast, or queues it after those that show or wait. */
  addToast: (toast: ToastOptions) => Toast;
};

/** {@link ToastOverlay}'s props. */
export type ToastOverlayProps = Omit<ViewProps, 'children'> & {
  /** What it shows toasts over, which fills it. */
  children?: ReactNode;
  /** Its handle, for what renders the overlay itself to show toasts. */
  ref?: Ref<ToastOverlayHandle>;
};

const ToastOverlayContext = createContext<ToastOverlayHandle | null>(null);

type Callbacks = Pick<ToastOptions, 'onButtonPress' | 'onDismiss'>;

/**
 * Shows toasts over what it holds, libadwaita's `AdwToastOverlay`: short
 * messages at its bottom that say something just happened, such as a note
 * deleted, with a button such as Undo. Each shows for a few seconds, one at a
 * time, and screen readers announce it. Escape, with the keyboard focus in
 * what it holds, closes the toast that shows.
 *
 * What it holds shows toasts with {@link useToastOverlay}. An app usually
 * has one, around its navigator in its root layout, so toasts show at the
 * bottom of the window. It fills its parent unless its style says otherwise.
 *
 * @example
 * ```tsx
 * export default function RootLayout() {
 *   return (
 *     <ToastOverlay>
 *       <Stack />
 *     </ToastOverlay>
 *   );
 * }
 * ```
 */
export default function ToastOverlay({children, ref, style, ...props}: ToastOverlayProps) {
  const nativeRef = useRef<React.ComponentRef<typeof ToastOverlayNativeComponent>>(null);
  // The toasts that show or wait, by their IDs.
  const toasts = useRef(new Map<number, Callbacks>());
  const [handle] = useState<ToastOverlayHandle>(() => {
    let lastId = 0;
    return {
      addToast({title, buttonLabel, priority, timeout = 5, onButtonPress, onDismiss}) {
        if (nativeRef.current == null) {
          throw new Error("addToast() is called while the ToastOverlay isn't rendered.");
        }
        const id = ++lastId;
        toasts.current.set(id, {onButtonPress, onDismiss});
        Commands.addToast(
          nativeRef.current,
          id,
          title,
          buttonLabel ?? '',
          priority === 'high',
          Math.max(0, Math.ceil(timeout)),
        );
        return {
          dismiss() {
            if (toasts.current.has(id) && nativeRef.current != null) {
              Commands.dismissToast(nativeRef.current, id);
            }
          },
        };
      },
    };
  });
  useImperativeHandle(ref, () => handle, [handle]);
  // Its toasts go with it.
  useEffect(() => {
    const shown = toasts.current;
    return () => {
      const dismissed = [...shown.values()];
      shown.clear();
      for (const toast of dismissed) {
        toast.onDismiss?.();
      }
    };
  }, []);
  return (
    <ToastOverlayNativeComponent
      {...props}
      ref={nativeRef}
      onToastButtonPress={event => toasts.current.get(event.nativeEvent.id)?.onButtonPress?.()}
      onToastDismiss={event => {
        const toast = toasts.current.get(event.nativeEvent.id);
        toasts.current.delete(event.nativeEvent.id);
        toast?.onDismiss?.();
      }}
      style={[styles.overlay, style]}>
      <Slot name="child" style={styles.child}>
        <ToastOverlayContext value={handle}>{children}</ToastOverlayContext>
      </Slot>
    </ToastOverlayNativeComponent>
  );
}

/**
 * The {@link ToastOverlay} that what calls it is in, which shows its toasts.
 *
 * @example
 * ```tsx
 * function NoteRow({note}: {note: Note}) {
 *   const toastOverlay = useToastOverlay();
 *   const remove = () => {
 *     hide(note);
 *     let undone = false;
 *     toastOverlay.addToast({
 *       title: `“${note.title}” deleted`,
 *       buttonLabel: 'Undo',
 *       onButtonPress: () => {
 *         undone = true;
 *         show(note);
 *       },
 *       onDismiss: () => !undone && deleteForGood(note),
 *     });
 *   };
 *   return <ActionRow title={note.title} suffix={<Button title="Delete" onPress={remove} />} />;
 * }
 * ```
 */
export function useToastOverlay(): ToastOverlayHandle {
  const toastOverlay = useContext(ToastOverlayContext);
  if (toastOverlay == null) {
    throw new Error(
      'useToastOverlay() is for what a ToastOverlay holds, and is called outside one. Put one around the app, in its root layout.',
    );
  }
  return toastOverlay;
}

const styles = StyleSheet.create({
  overlay: {flex: 1},
  child: {flex: 1},
});
