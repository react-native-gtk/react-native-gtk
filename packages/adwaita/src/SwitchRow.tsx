import {Slots} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';

import SwitchRowNativeComponent, {Commands, type NativeProps} from './SwitchRowNativeComponent';

export type SwitchRowProps = Omit<NativeProps, 'onValueChange' | 'style'> & {
  // When a person toggled the switch. The row turns it back to `value`
  // unless `value` changes to it, as Switch does.
  onValueChange?: (value: boolean) => void;
  // What it shows before its title, such as an icon. A fragment holds more
  // than one, start to end, which libadwaita spaces.
  prefix?: ReactNode;
};

// An AdwSwitchRow: a row of a BoxedList with a title, a subtitle below it,
// and a switch at its end, which a click anywhere on the row toggles, with
// Switch's value, onValueChange and disabled. GTK lays it out, in the boxed
// list, so it takes no style.
export function SwitchRow({prefix, value, onValueChange, ...props}: SwitchRowProps) {
  const ref = useRef<React.ComponentRef<typeof SwitchRowNativeComponent>>(null);
  // The value the person toggled the switch to last, as Switch keeps its
  // native value.
  const [native, setNative] = useState<{value: boolean | null}>({value: null});
  useLayoutEffect(() => {
    const jsValue = value === true;
    if (native.value != null && native.value !== jsValue && ref.current != null) {
      Commands.setValue(ref.current, jsValue);
    }
  }, [value, native]);
  return (
    <SwitchRowNativeComponent
      {...props}
      ref={ref}
      value={value === true}
      onValueChange={event => {
        onValueChange?.(event.nativeEvent.value);
        setNative({value: event.nativeEvent.value});
      }}>
      <Slots key="prefix" name="prefix">
        {prefix}
      </Slots>
    </SwitchRowNativeComponent>
  );
}
