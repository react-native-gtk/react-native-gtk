import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

// A toggle of the group, in the order they show.
export type NativeToggle = Readonly<{
  // What the group's active names it by.
  name: string;
  // Its label, its icon's name in the icon theme, or both.
  label: string;
  iconName: string;
  // Shown on hover, and read by assistive technologies.
  tooltip: string;
  disabled: boolean;
}>;

export type ActiveChangeEvent = Readonly<{
  // The name of the toggle the user made active.
  name: string;
}>;

export interface NativeProps extends ViewProps {
  toggles?: ReadonlyArray<NativeToggle>;
  // The name of the active toggle, or none when no toggle has it.
  active?: CodegenTypes.WithDefault<string, ''>;
  // Whether every toggle is as wide as the widest.
  homogeneous?: CodegenTypes.WithDefault<boolean, false>;
  // Whether the toggles' labels ellipsize where the group is too narrow.
  canShrink?: CodegenTypes.WithDefault<boolean, true>;
  orientation?: CodegenTypes.WithDefault<'horizontal' | 'vertical', 'horizontal'>;
  // libadwaita's style classes: no background, and round ends.
  flat?: CodegenTypes.WithDefault<boolean, false>;
  round?: CodegenTypes.WithDefault<boolean, false>;
  // When the user made another toggle active.
  onActiveChange?: CodegenTypes.DirectEventHandler<ActiveChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Makes the toggle active, as the props say, after the user made another
  // one active.
  readonly setActive: (viewRef: React.ElementRef<ComponentType>, name: string) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setActive'],
});

// An AdwToggleGroup, exclusive toggles in a row, which takes the size GTK
// gives it. The package's shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwToggleGroup', {
  interfaceOnly: true,
}) as ComponentType;
