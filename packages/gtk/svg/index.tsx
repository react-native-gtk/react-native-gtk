import type {ColorValue, ViewProps} from 'react-native';

import NativeGtkIcons from './NativeGtkIcons';
import GtkSvg from './SvgNativeComponent';

export type SvgProps = Omit<ViewProps, 'children'> & {
  // The SVG's text. GTK draws it, with its symbolic colors, states and
  // animations.
  source?: string;
  // Or the name of an icon the host was given (registerIcon).
  icon?: string;
  // What it draws in the foreground color with; the text color around it,
  // which follows the theme, without one.
  color?: ColorValue;
  // The index of its state, for an SVG that has states. It moves between them
  // as the SVG animates it, if it does.
  state?: number;
};

// Shows an SVG, at the size its style gives it. With an accessibilityLabel, it's
// an image to assistive technologies; without one, it's decoration.
export function Svg({state, ...props}: SvgProps) {
  return (
    <GtkSvg
      role={props.accessibilityLabel != null ? 'img' : undefined}
      {...props}
      svgState={state ?? 0}
    />
  );
}

// Gives the host an icon, as a compiled GResource in base64, so that Svg's `icon`
// shows it.
export function registerIcon(name: string, resource: string) {
  NativeGtkIcons.registerIcon(name, resource);
}

// And has the icon theme find it, for what takes only an icon's name, such as a
// tab.
export function addIconToTheme(name: string, resource: string) {
  NativeGtkIcons.addIconToTheme(name, resource);
}

// The size of an icon at the theme's normal size, which icons take without one
// of their own: 16 in GTK's and libadwaita's themes.
export const normalIconSize = NativeGtkIcons.getConstants().normalIconSize;
