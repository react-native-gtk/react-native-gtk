import {createContext, useContext} from 'react';

/** What {@link usePopover} gives what a popover shows. */
export type PopoverHandle = {
  /**
   * Closes the popover, as Escape does: a `MenuButton`'s closes, and a
   * `Popover` asks to close (`onRequestClose`).
   */
  close: () => void;
};

// What a Popover and a MenuButton give what their popovers show.
export const PopoverContext = createContext<PopoverHandle | null>(null);

/**
 * The popover that what calls it shows in, a `Popover`'s or a `MenuButton`'s,
 * which it closes once a person has chosen something in it, as GTK's popovers
 * close after a choice.
 *
 * @example
 * ```tsx
 * function Speeds() {
 *   const popover = usePopover();
 *   return [0.5, 1, 1.5, 2].map(speed => (
 *     <Button
 *       key={speed}
 *       title={`${speed}×`}
 *       onPress={() => {
 *         setSpeed(speed);
 *         popover.close();
 *       }}
 *     />
 *   ));
 * }
 *
 * <MenuButton title="Speed" popover={<Speeds />} />;
 * ```
 */
export function usePopover(): PopoverHandle {
  const popover = useContext(PopoverContext);
  if (popover == null) {
    throw new Error(
      "usePopover() is for what a Popover's content or a MenuButton's popover shows, and is called outside one.",
    );
  }
  return popover;
}
