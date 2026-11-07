import {Slots} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';

import ActionRowNativeComponent, {type NativeProps} from './ActionRowNativeComponent';

export type ActionRowProps = Omit<NativeProps, 'activatable' | 'onActivate' | 'style'> & {
  // What it shows before its title, such as an icon. A fragment holds more
  // than one, start to end, which libadwaita spaces.
  prefix?: ReactNode;
  // What it shows after it, such as a button, or the row's value.
  suffix?: ReactNode;
  // Makes the row activatable: a person's click, or Enter or Space while it
  // has the keyboard focus, activates it.
  onActivate?: () => void;
};

// An AdwActionRow: a row of a BoxedList with a title, a subtitle below it,
// and what it shows before and after them, which libadwaita lays out, each
// centered down. GTK lays it out, in the boxed list, so it takes no style.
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
