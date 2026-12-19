import {Children, Fragment, isValidElement, type Key, type ReactNode} from 'react';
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

export type SlotsProps = {
  // Which of its container's slots each fills.
  name: string;
  // What fills them, one each: a fragment holds more than one, in order.
  children?: ReactNode;
};

// One Slot named `name` for each child, for a container that holds many in
// one place, as a header bar holds its start's widgets: it adds each with its
// GTK widget's own call, which spaces them as the theme says.
export function Slots({name, children}: SlotsProps) {
  return slotChildren(children).map(([key, child]) => (
    <Slot key={key} name={name}>
      {child}
    </Slot>
  ));
}

// The children, with fragments' children in their place, each with a key
// that stays while those before it come and go.
function slotChildren(children: ReactNode, prefix = ''): Array<[Key, ReactNode]> {
  return Children.toArray(children).flatMap((child, index) => {
    // Children.toArray gives each element a key from its own or its place.
    const key = `${prefix}${isValidElement(child) ? String(child.key) : index}`;
    if (isValidElement<{children?: ReactNode}>(child) && child.type === Fragment) {
      return slotChildren(child.props.children, `${key}/`);
    }
    return [[key, child] as [Key, ReactNode]];
  });
}
