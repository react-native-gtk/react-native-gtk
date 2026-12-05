import type {ColorValue, ViewProps} from 'react-native';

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
