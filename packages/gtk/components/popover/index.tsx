import {type ReactNode, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {ViewProps} from 'react-native';

import {PopoverContent} from './PopoverContent';
import GtkPopover, {Commands} from './PopoverNativeComponent';

export {type PopoverHandle, usePopover} from './usePopover';

/** {@link Popover}'s props. */
export type PopoverProps = ViewProps & {
  /**
   * Whether its popover shows.
   *
   * @default false
   */
  visible?: boolean;
  /**
   * Called when a person asks to close it: with Escape, a press outside it,
   * or {@link usePopover}'s `close()`. It shows again unless `visible`
   * becomes false.
   */
  onRequestClose?: () => void;
  /** What its popover shows, while `visible`. */
  content?: ReactNode;
  /** What it holds, which the popover points at, laid out as a `View`'s children. */
  children?: ReactNode;
};

/**
 * A view, laid out as any, with a popover, GTK's `GtkPopover`, that points at
 * the view while `visible`: below it, or above it without room there, so the
 * view is best as large as what it holds, as a `View` is. The popover
 * is as large as its `content`, which a `ScrollView` scrolls if it can be
 * larger than the window. While it shows, it takes the keyboard focus, and
 * Escape or a press outside it asks to close it. A `MenuButton` opens one of
 * its own with `popover`.
 *
 * @example
 * ```tsx
 * <Popover
 *   visible={choosing}
 *   onRequestClose={() => setChoosing(false)}
 *   content={
 *     <Colors
 *       onChoose={color => {
 *         setColor(color);
 *         setChoosing(false);
 *       }}
 *     />
 *   }>
 *   <Pressable accessibilityLabel="Color" onPress={() => setChoosing(true)}>
 *     <Swatch color={color} />
 *   </Pressable>
 * </Popover>
 * ```
 */
export function Popover({
  visible = false,
  onRequestClose,
  content,
  children,
  ...props
}: PopoverProps) {
  const ref = useRef<React.ComponentRef<typeof GtkPopover>>(null);
  // Whether GTK shows it, once it has closed it, as Switch keeps its native
  // value: it shows again if `visible` stays true.
  const [native, setNative] = useState<{visible: boolean | null}>({visible: null});
  useLayoutEffect(() => {
    if (native.visible != null && native.visible !== visible && ref.current != null) {
      Commands.setVisible(ref.current, visible);
    }
  }, [visible, native]);
  const handle = useMemo(() => ({close: () => onRequestClose?.()}), [onRequestClose]);
  return (
    <GtkPopover
      {...props}
      ref={ref}
      visible={visible}
      onRequestClose={() => {
        onRequestClose?.();
        setNative({visible: false});
      }}>
      {children}
      {/* Last, after what it points at. */}
      {visible && <PopoverContent handle={handle}>{content}</PopoverContent>}
    </GtkPopover>
  );
}
