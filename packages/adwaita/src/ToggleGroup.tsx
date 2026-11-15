import {useLayoutEffect, useRef, useState} from 'react';
import type {ViewProps} from 'react-native';

import ToggleGroupNativeComponent, {Commands} from './ToggleGroupNativeComponent';

export type Toggle = {
  // What the group's `active` names it by.
  name: string;
  label?: string;
  // An icon of `@react-native-gtk/icons`, such as `icon={ListIcon}`.
  icon?: {iconName: string; addToTheme: () => void};
  // Or the name of one in the icon theme.
  iconName?: string;
  // Shown on hover, and read by assistive technologies: an icon alone needs
  // one.
  tooltip?: string;
  disabled?: boolean;
};

export type ToggleGroupProps = Omit<ViewProps, 'children'> & {
  // Its toggles, in order.
  toggles: Toggle[];
  // The name of the active toggle, or none.
  active?: string;
  // When the user made the toggle with this name active. The group makes
  // `active`'s active again unless it changes to it.
  onActiveChange?: (name: string) => void;
  // Every toggle as wide as the widest.
  homogeneous?: boolean;
  // Whether labels ellipsize where the group is too narrow; true by default.
  canShrink?: boolean;
  orientation?: 'horizontal' | 'vertical';
  // libadwaita's styles: no background, as in a header bar's toolbar.
  appearance?: 'flat';
  // Round ends, and round toggles.
  shape?: 'round';
};

// An AdwToggleGroup: exclusive toggles, of which `active` names the one
// that is on, as a choice between views or modes. GTK sizes it.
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
