import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ActiveChangeEvent = Readonly<{
  // Whether the person turned it on.
  active: boolean;
}>;

export interface NativeProps extends ViewProps {
  title?: CodegenTypes.WithDefault<string, ''>;
  // The name of an icon in the icon theme.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  // A button style of the theme.
  appearance?: CodegenTypes.WithDefault<'none' | 'flat', 'none'>;
  // A shape of the theme, with any appearance.
  shape?: CodegenTypes.WithDefault<'none' | 'pill' | 'circular', 'none'>;
  // Whether it's on.
  active?: CodegenTypes.WithDefault<boolean, false>;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
  // A person toggled it: a click, or Enter or Space while it has the keyboard
  // focus.
  onActiveChange?: CodegenTypes.DirectEventHandler<ActiveChangeEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Turns it on or off, as the props say, after a person toggled it.
  readonly setActive: (viewRef: React.ElementRef<ComponentType>, active: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setActive'],
});

// A GtkToggleButton. The package's shadow node lays it out at the size GTK
// gives it.
export default codegenNativeComponent<NativeProps>('GtkToggleButton', {
  interfaceOnly: true,
}) as ComponentType;
