import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ValueChangeEvent = Readonly<{
  // Whether the person turned the switch on.
  value: boolean;
}>;

export interface NativeProps extends ViewProps {
  /** The row's title. */
  title?: CodegenTypes.WithDefault<string, ''>;
  /** A line below the title, which wraps. */
  subtitle?: CodegenTypes.WithDefault<string, ''>;
  /** Whether the switch is on. */
  value?: CodegenTypes.WithDefault<boolean, false>;
  /** Whether a person can't toggle it, which dims the row. */
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  // A person toggled the switch: a click on the row or the switch, or Enter
  // or Space while it has the keyboard focus.
  onValueChange?: CodegenTypes.DirectEventHandler<ValueChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Turns the switch on or off, as the props say, after a person toggled it.
  readonly setValue: (viewRef: React.ElementRef<ComponentType>, value: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setValue'],
});

// An AdwSwitchRow, a row of a BoxedList with a switch at its end: its
// children are slots, what it shows before its title ('prefix'). The
// package's shadow node lays it out at the size GTK gives it.
export default codegenNativeComponent<NativeProps>('AdwSwitchRow', {
  interfaceOnly: true,
}) as ComponentType;
