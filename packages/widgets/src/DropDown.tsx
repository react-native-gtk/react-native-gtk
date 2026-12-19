import {type ComponentRef, useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {ViewProps} from 'react-native';

import GtkDropDown, {Commands} from './DropDownNativeComponent';

/** An item of a {@link DropDown}. */
export type DropDownItem = {
  /** What the drop-down's `value` names the item by, unique among its items. */
  value: string;
  /** What the drop-down and its popover show for the item, as plain text. */
  label: string;
};

/** {@link DropDown}'s props. */
export type DropDownProps = Omit<ViewProps, 'children'> & {
  /** The items a person chooses from, in the order the popover lists them. */
  items: DropDownItem[];
  /**
   * The value of the chosen item. Without one, the drop-down shows its first
   * item, as GTK always shows one. With one no item has, it does too, and
   * reports an error in development: the app keeps its value among its
   * items' values.
   */
  value?: string;
  /**
   * Called when a person chooses another item, with its value. The drop-down
   * turns back to `value` unless `value` changes to it, as a `Switch` does.
   */
  onValueChange?: (value: string) => void;
  /** Whether a person can't choose, which dims it. */
  disabled?: boolean;
};

/**
 * A button that chooses one of its items, GTK's `GtkDropDown`, where a
 * `ComboRow` doesn't fit, as in a header bar, a toolbar or a form laid out
 * with `View`: it shows the chosen item's label, and a click, or Enter or
 * Space while it has the keyboard focus, opens a popover that lists the
 * items. It takes the same items as a `ComboRow`, and it's controlled, as a
 * `Switch` is, by its `value` and `onValueChange`. Its `style` lays it out,
 * as wide as the chosen item's label unless it sizes it. Give it an
 * `accessibilityLabel`, which screen readers read with the chosen item:
 * without one, GTK names it by the chosen item alone, and a `tooltip` only
 * describes it.
 *
 * @example
 * ```tsx
 * <DropDown
 *   accessibilityLabel="Sort By"
 *   items={[
 *     {value: 'name', label: 'Name'},
 *     {value: 'date', label: 'Date Added'},
 *     {value: 'size', label: 'Size'},
 *   ]}
 *   value={sort}
 *   onValueChange={setSort}
 * />
 * ```
 */
export function DropDown({items, value, onValueChange, ...props}: DropDownProps) {
  // Once each time it changes, rather than on each render.
  const error = __DEV__ ? itemsError(props.accessibilityLabel, items, value) : null;
  useEffect(() => {
    if (error != null) {
      console.error(error);
    }
  }, [error]);
  const ref = useRef<ComponentRef<typeof GtkDropDown>>(null);
  // The value the person chose last, as Switch keeps its native value.
  const [native, setNative] = useState<{value: string | null}>({value: null});
  useLayoutEffect(() => {
    if (native.value != null && native.value !== value && ref.current != null) {
      Commands.setValue(ref.current, value ?? '');
    }
  }, [value, native]);
  return (
    <GtkDropDown
      {...props}
      ref={ref}
      items={items.map(item => ({value: item.value, label: item.label}))}
      value={value}
      onValueChange={event => {
        onValueChange?.(event.nativeEvent.value);
        setNative({value: event.nativeEvent.value});
      }}
    />
  );
}

// What the drop-down can't show as the app says, if anything: items with the
// same value, of which it only ever chooses the first, and a value no item
// has, for which it shows its first item. It names the drop-down by its
// label, if it has one.
function itemsError(
  label: string | undefined,
  items: DropDownItem[],
  value: string | undefined,
): string | null {
  const name = label ? `DropDown "${label}"` : 'DropDown';
  const values = items.map(item => item.value);
  const duplicate = values.find((itemValue, index) => values.indexOf(itemValue) !== index);
  if (duplicate != null) {
    return `${name} has more than one item with the value "${duplicate}"`;
  }
  if (value != null && items.length > 0 && !values.includes(value)) {
    return `${name} has no item with the value "${value}", so it shows its first`;
  }
  return null;
}
