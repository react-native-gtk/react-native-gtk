import {useLayoutEffect, useRef, useState} from 'react';
import type {ViewProps} from 'react-native';

import ToggleGroupNativeComponent, {Commands} from './ToggleGroupNativeComponent';

/** A toggle of a {@link ToggleGroup}, with a label, an icon, or both. */
export type Toggle = {
  /** What the group's `active` names it by. */
  name: string;
  /** Its label. */
  label?: string;
  /** An icon of `@react-native-gtk/icons`, such as `icon={ViewListIcon}`. */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /**
   * Shown on hover, and read by assistive technologies: a toggle with only
   * an icon needs one.
   */
  tooltip?: string;
  /** Whether a person can't make it active, which dims it. */
  disabled?: boolean;
};

/** {@link ToggleGroup}'s props. */
export type ToggleGroupProps = Omit<ViewProps, 'children'> & {
  /** Its toggles, in order. */
  toggles: Toggle[];
  /** The name of the active toggle, or none. */
  active?: string;
  /**
   * Called when the user makes the toggle with this name active. The group
   * makes `active`'s toggle active again unless `active` changes to it, as a
   * `Switch` does with its value.
   */
  onActiveChange?: (name: string) => void;
  /**
   * Whether every toggle is as wide as the widest.
   *
   * @default false
   */
  homogeneous?: boolean;
  /**
   * Whether labels ellipsize where the group is too narrow.
   *
   * @default true
   */
  canShrink?: boolean;
  /**
   * Whether its toggles are in a row or a column.
   *
   * @default 'horizontal'
   */
  orientation?: 'horizontal' | 'vertical';
  /** `'flat'`: no background, as in a header bar. */
  appearance?: 'flat';
  /** `'round'`: round ends, and round toggles. */
  shape?: 'round';
};

/**
 * Exclusive toggles, libadwaita's `AdwToggleGroup`, of which `active` names
 * the one that's on, for a choice between views or modes. GTK sizes it.
 *
 * @example
 * ```tsx
 * <ToggleGroup
 *   toggles={[
 *     {name: 'list', icon: ViewListIcon, tooltip: 'List'},
 *     {name: 'grid', icon: ViewGridIcon, tooltip: 'Grid'},
 *   ]}
 *   active={view}
 *   onActiveChange={setView}
 * />
 * ```
 */
export default function ToggleGroup({
  toggles,
  active,
  onActiveChange,
  appearance,
  shape,
  ...props
}: ToggleGroupProps) {
  const ref = useRef<React.ComponentRef<typeof ToggleGroupNativeComponent>>(null);
  // The toggle the user made active last, as Switch keeps its native value.
  const [native, setNative] = useState<{name: string | null}>({name: null});
  useLayoutEffect(() => {
    if (native.name != null && native.name !== active && ref.current != null) {
      Commands.setActive(ref.current, active ?? '');
    }
  }, [active, native]);
  return (
    <ToggleGroupNativeComponent
      {...props}
      ref={ref}
      toggles={toggles.map(toggle => {
        toggle.icon?.addToTheme();
        return {
          name: toggle.name,
          label: toggle.label ?? '',
          iconName: toggle.icon?.iconName ?? toggle.iconName ?? '',
          tooltip: toggle.tooltip ?? '',
          disabled: toggle.disabled ?? false,
        };
      })}
      active={active}
      flat={appearance === 'flat'}
      round={shape === 'round'}
      onActiveChange={event => {
        onActiveChange?.(event.nativeEvent.name);
        setNative({name: event.nativeEvent.name});
      }}
    />
  );
}
