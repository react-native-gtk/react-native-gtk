import type {ColorValue, ViewProps} from 'react-native';

import GtkSvg from './SvgNativeComponent';

/** {@link Svg}'s props. */
export type SvgProps = Omit<ViewProps, 'children'> & {
  /**
   * The SVG's text. GTK draws it, with its symbolic colors, states and
   * animations.
   */
  source?: string;
  /**
   * Or the name of an icon given as a compiled GResource to `registerIcon`,
   * as `@react-native-gtk/icons` does.
   */
  icon?: string;
  /**
   * What it draws in the foreground color with: the shapes GTK's SVG
   * attributes paint so, `gpa:fill="foreground"` or
   * `gpa:stroke="foreground"`. Without one, the text color around it, which
   * follows the theme.
   */
  color?: ColorValue;
  /**
   * The index of its state, for an SVG that has states. It moves between
   * them as the SVG animates it, if it does.
   *
   * @default 0
   */
  state?: number;
};

/**
 * An SVG, at the size its style gives it, which GTK draws, with its symbolic
 * colors, states and animations, as GNOME's icons have them. With an
 * `accessibilityLabel`, it's an image to assistive technologies; without
 * one, it's decoration.
 *
 * @example
 * ```tsx
 * const drop = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:gpa="https://www.gtk.org/grappa"
 *   gpa:version="1" width="16" height="16">
 *   <path d="M8 1.5C8 1.5 3 7.2 3 10a5 5 0 0 0 10 0c0-2.8-5-8.5-5-8.5z" gpa:fill="foreground"/>
 * </svg>`;
 *
 * <Svg source={drop} color="#3584e4" style={{width: 64, height: 64}} accessibilityLabel="Rain" />
 * ```
 */
export function Svg({state, ...props}: SvgProps) {
  return (
    <GtkSvg
      role={props.accessibilityLabel != null ? 'img' : undefined}
      {...props}
      svgState={state ?? 0}
    />
  );
}
