import type {ColorValue, ViewProps} from 'react-native';

import GtkButton from './ButtonNativeComponent';

/** {@link Button}'s props. */
export type ButtonProps = Omit<ViewProps, 'children'> & {
  /** Its label. */
  title?: string;
  /**
   * An icon of `@react-native-gtk/icons`, such as `icon={HeartIcon}`, which
   * the theme lays out beside its title. With an icon alone, give it a
   * `tooltip`, which names it too.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /**
   * A button style of the theme: in the accent color (`'suggested'`), for
   * a page's main action, in a destructive color (`'destructive'`), or with
   * no background (`'flat'`), as in a header bar.
   */
  appearance?: 'suggested' | 'destructive' | 'flat';
  /**
   * A shape of the theme, which takes any appearance: a pill, rounded and
   * wider, for a page's main action, or a circle, for an icon alone.
   */
  shape?: 'pill' | 'circular';
  /**
   * What it fills the button with, over its appearance. In an Adwaita app,
   * it's libadwaita's suggested button in that color, with its feedback.
   * GTK's own theme has no feedback for it, so there it stays the same in
   * every state.
   */
  color?: ColorValue;
  /** Whether a person can't press it, which dims it. */
  disabled?: boolean;
  /**
   * Called when a person presses it: a click, a tap, or Enter or Space while
   * it has the keyboard focus.
   */
  onPress?: () => void;
};

/**
 * A button of the theme, GTK's `GtkButton`, which looks and behaves as the
 * theme has it: with libadwaita, as in GNOME's apps. It takes the place of
 * `Button` from `react-native`, which React Native is deprecating and GTK doesn't
 * have. Its `style` lays it out, and its look is the theme's: for a design of
 * your own, use `Pressable`.
 *
 * @example
 * ```tsx
 * <Button title="Save" appearance="suggested" onPress={save} />
 * <Button title="Continue" appearance="suggested" shape="pill" onPress={next} />
 * <Button icon={HeartIcon} tooltip="Add to Favorites" appearance="flat" onPress={favorite} />
 * ```
 */
export function Button({icon, iconName, onPress, ...props}: ButtonProps) {
  icon?.addToTheme();
  return (
    <GtkButton
      {...props}
      iconName={icon?.iconName ?? iconName}
      onPress={onPress != null ? () => onPress() : undefined}
    />
  );
}
