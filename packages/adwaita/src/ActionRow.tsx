import {Slots} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';

import ActionRowNativeComponent, {type NativeProps} from './ActionRowNativeComponent';

/** {@link ActionRow}'s props. */
export type ActionRowProps = Omit<NativeProps, 'activatable' | 'onActivate' | 'style'> & {
  /**
   * What it shows before its title, such as an icon. A fragment holds more
   * than one, start to end, which libadwaita spaces.
   */
  prefix?: ReactNode;
  /** What it shows after its title, such as a button, or the row's value. */
  suffix?: ReactNode;
  /**
   * Called when a person activates the row: a click, or Enter or Space while
   * it has the keyboard focus. With it, the row highlights under the pointer.
   */
  onActivate?: () => void;
};

/**
 * A row of a {@link BoxedList}, libadwaita's `AdwActionRow`: a title, a
 * subtitle below it, and what it shows before and after them, each centered
 * down. Its title and subtitle are plain text, never Pango markup. GTK lays
 * it out in the boxed list, so it takes no style.
 *
 * @example
 * ```tsx
 * <BoxedList>
 *   <ActionRow
 *     title="Language"
 *     subtitle="English"
 *     suffix={<ArrowSmallRightIcon />}
 *     onActivate={openLanguages}
 *   />
 * </BoxedList>
 * ```
 */
export function ActionRow({prefix, suffix, onActivate, ...props}: ActionRowProps) {
  return (
    <ActionRowNativeComponent
      {...props}
      activatable={onActivate != null}
      onActivate={onActivate != null ? () => onActivate() : undefined}>
      <Slots key="prefix" name="prefix">
        {prefix}
      </Slots>
      <Slots key="suffix" name="suffix">
        {suffix}
      </Slots>
    </ActionRowNativeComponent>
  );
}
