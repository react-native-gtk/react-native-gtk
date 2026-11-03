import type {ReactNode} from 'react';
import type {ViewProps} from 'react-native';

import GtkSlot from './SlotNativeComponent';

export type SlotProps = ViewProps & {
  // Which of its container's slots it fills, as the container names them.
  name: string;
  children?: ReactNode;
};

// What a component whose GTK widget holds React content wraps each part of it
// in, such as a header bar's start, end and title: the container puts it in
// the slot its name says (<rngtk/Slot.h>). GTK places it, out of its parent's
// layout, at the size GTK gives it along each axis the container fills it on,
// and at the size of what it holds along the others, which `style` lays out.
export function Slot(props: SlotProps) {
  return <GtkSlot {...props} />;
}
