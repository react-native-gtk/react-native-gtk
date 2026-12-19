import {Slots} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useEffect, useLayoutEffect, useRef, useState} from 'react';

import ComboRowNativeComponent, {Commands, type NativeProps} from './ComboRowNativeComponent';

/** An item of a {@link ComboRow}. */
export type ComboRowItem = {
  /** What the row's `value` names the item by, unique among its items. */
  value: string;
  /** What the row and its popover show for the item, as plain text. */
  label: string;
};

/** {@link ComboRow}'s props. */
export type ComboRowProps = Omit<NativeProps, 'items' | 'value' | 'onValueChange' | 'style'> & {
  /** The items a person chooses from, in the order the popover lists them. */
  items: ComboRowItem[];
  /**
   * The value of the chosen item. Without one, the row shows its first item,
   * as libadwaita always shows one. With one no item has, it does too, and
   * reports an error in development: the app keeps its value among its
   * items' values.
   */
  value?: string;
  /**
   * Called when a person chooses another item, with its value. The row turns
   * back to `value` unless `value` changes to it, as a `Switch` does.
   */
  onValueChange?: (value: string) => void;
  /**
   * What it shows before its title, such as an icon. A fragment holds more
   * than one, start to end, which libadwaita spaces.
   */
  prefix?: ReactNode;
  /** What it shows at its end, after the chosen item and its arrow. */
  suffix?: ReactNode;
};

/**
 * A row of a {@link BoxedList} that chooses one of its items, libadwaita's
 * `AdwComboRow`: a title, a subtitle below it, and the chosen item's label at
 * its end. A click, or Enter or Space while it has the keyboard focus, opens a
 * popover that lists the items. It's controlled, as a `Switch` is, by its
 * `value` and `onValueChange`. GTK lays it out in the boxed list, so it takes
 * no style.
 *
 * @example
 * ```tsx
 * <BoxedList>
 *   <ComboRow
 *     title="Sort By"
 *     items={[
 *       {value: 'name', label: 'Name'},
 *       {value: 'date', label: 'Date Added'},
 *       {value: 'size', label: 'Size'},
 *     ]}
 *     value={sort}
 *     onValueChange={setSort}
 *   />
 * </BoxedList>
 * ```
 */
export function ComboRow({items, value, onValueChange, prefix, suffix, ...props}: ComboRowProps) {
  // Once each time it changes, rather than on each render.
  const error = __DEV__ ? itemsError(props.title, items, value) : null;
  useEffect(() => {
    if (error != null) {
      console.error(error);
    }
  }, [error]);
  const ref = useRef<React.ComponentRef<typeof ComboRowNativeComponent>>(null);
  // The value the person chose last, as Switch keeps its native value.
  const [native, setNative] = useState<{value: string | null}>({value: null});
  useLayoutEffect(() => {
    if (native.value != null && native.value !== value && ref.current != null) {
      Commands.setValue(ref.current, value ?? '');
    }
  }, [value, native]);
  return (
    <ComboRowNativeComponent
      {...props}
      ref={ref}
      items={items.map(item => ({value: item.value, label: item.label}))}
      value={value}
      onValueChange={event => {
        onValueChange?.(event.nativeEvent.value);
        setNative({value: event.nativeEvent.value});
      }}>
      <Slots key="prefix" name="prefix">
        {prefix}
      </Slots>
      <Slots key="suffix" name="suffix">
        {suffix}
      </Slots>
    </ComboRowNativeComponent>
  );
}

// What the row can't show as the app says, if anything: items with the same
// value, of which it only ever chooses the first, and a value no item has,
// for which it shows its first item.
function itemsError(
  title: string | null | undefined,
  items: ComboRowItem[],
  value: string | undefined,
): string | null {
  const values = items.map(item => item.value);
  const duplicate = values.find((itemValue, index) => values.indexOf(itemValue) !== index);
  if (duplicate != null) {
    return `ComboRow "${title ?? ''}" has more than one item with the value "${duplicate}"`;
  }
  if (value != null && items.length > 0 && !values.includes(value)) {
    return `ComboRow "${title ?? ''}" has no item with the value "${value}", so it shows its first`;
  }
  return null;
}
