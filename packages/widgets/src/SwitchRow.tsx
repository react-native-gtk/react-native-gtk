import {Slots} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';

import SwitchRowNativeComponent, {Commands, type NativeProps} from './SwitchRowNativeComponent';

/** {@link SwitchRow}'s props. */
export type SwitchRowProps = Omit<NativeProps, 'onValueChange' | 'style'> & {
  /**
   * Called when a person toggles the switch: a click on the row or the
   * switch, or Enter or Space while it has the keyboard focus. The row turns
   * it back to `value` unless `value` changes to it, as a `Switch` does.
   */
  onValueChange?: (value: boolean) => void;
  /**
   * What it shows before its title, such as an icon. A fragment holds more
   * than one, start to end, which libadwaita spaces.
   */
  prefix?: ReactNode;
};

/**
 * A row of a {@link BoxedList} with a switch at its end, libadwaita's
 * `AdwSwitchRow`: a title, a subtitle below it, and the switch, which a
 * click anywhere on the row toggles, with `Switch`'s `value`,
 * `onValueChange` and `disabled`. GTK lays it out in the boxed list, so it
 * takes no style.
 *
 * @example
 * ```tsx
 * <BoxedList>
 *   <SwitchRow
 *     title="Notifications"
 *     subtitle="Show a banner for new messages"
 *     value={notify}
 *     onValueChange={setNotify}
 *   />
 * </BoxedList>
 * ```
 */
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
