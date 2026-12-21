import {useLayoutEffect, useRef, useState} from 'react';
import type {ViewProps} from 'react-native';

import ToggleButtonNativeComponent, {Commands} from './ToggleButtonNativeComponent';

/** {@link ToggleButton}'s props. */
export type ToggleButtonProps = Omit<ViewProps, 'children'> & {
  /** Its label. */
  title?: string;
  /**
   * An icon of `@react-native-gtk/icons`, such as `icon={LoupeIcon}`,
   * which the theme lays out beside its title. With an icon alone, give it a
   * `tooltip`, which names it too.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /**
   * `'flat'`: no background while it's off. A header bar makes those with an
   * icon flat already.
   */
  appearance?: 'flat';
  /**
   * A shape of the theme: a pill, rounded and wider, or a circle, for an
   * icon alone.
   */
  shape?: 'pill' | 'circular';
  /** Whether it's on, which shows it pressed. */
  active?: boolean;
  /**
   * Called when a person toggles it: a click, a tap, or Enter or Space while
   * it has the keyboard focus. It turns back to `active` unless `active`
   * changes to it, as a `Switch` does with its value.
   */
  onActiveChange?: (active: boolean) => void;
  /** Whether a person can't toggle it, which dims it. */
  disabled?: boolean;
};

/**
 * A button that stays pressed while it's on, GTK's `GtkToggleButton`, for
 * what a person turns on and off: the search in a header bar while the search
 * shows, a sidebar, or a formatting style such as bold. It looks as the
 * theme's `Button` does, and `active` and `onActiveChange` say whether it's
 * on, as a `Switch`'s `value` and `onValueChange` do. For a choice between a
 * few options, use a `ToggleGroup`.
 *
 * @example
 * ```tsx
 * <ToggleButton title="Bold" appearance="flat" active={bold} onActiveChange={setBold} />
 * <ToggleButton
 *   icon={LoupeIcon}
 *   tooltip="Search"
 *   active={searching}
 *   onActiveChange={setSearching}
 * />
 * ```
 */
export function ToggleButton({
  icon,
  iconName,
  active,
  onActiveChange,
  ...props
}: ToggleButtonProps) {
  icon?.addToTheme();
  const ref = useRef<React.ComponentRef<typeof ToggleButtonNativeComponent>>(null);
  // What the person toggled it to last, as Switch keeps its native value.
  const [native, setNative] = useState<{active: boolean | null}>({active: null});
  useLayoutEffect(() => {
    const jsActive = active === true;
    if (native.active != null && native.active !== jsActive && ref.current != null) {
      Commands.setActive(ref.current, jsActive);
    }
  }, [active, native]);
  return (
    <ToggleButtonNativeComponent
      {...props}
      ref={ref}
      iconName={icon?.iconName ?? iconName}
      active={active === true}
      onActiveChange={event => {
        onActiveChange?.(event.nativeEvent.active);
        setNative({active: event.nativeEvent.active});
      }}
    />
  );
}
