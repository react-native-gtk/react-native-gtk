import type {ColorValue, ViewProps} from 'react-native';

import GtkButton from './ButtonNativeComponent';

export type ButtonProps = Omit<ViewProps, 'children'> & {
  title?: string;
  // An icon of `@react-native-gtk/icons`, such as `icon={HeartIcon}`.
  icon?: {iconName: string; addToTheme: () => void};
  // Or the name of one in the icon theme.
  iconName?: string;
  // A button style of the theme: an accent color, a destructive one, or no
  // background.
  appearance?: 'suggested' | 'destructive' | 'flat';
  // A shape of the theme, which takes any appearance: a pill, rounded and
  // wider, as for a page's main action, or a circle, for an icon alone.
  shape?: 'pill' | 'circular';
  // What it fills the button with, over its appearance, as the theme fills
  // one: libadwaita's suggested button in it, with its feedback.
  color?: ColorValue;
  disabled?: boolean;
  onPress?: () => void;
};

// A GtkButton, which looks and behaves as the theme and GTK have it: with
// libadwaita, as in GNOME's apps. `Button` from `react-native` is the same
// button, with React Native's props.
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
