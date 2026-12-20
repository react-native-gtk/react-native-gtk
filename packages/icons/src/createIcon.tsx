import {Svg} from '@react-native-gtk/widgets';
import {addIconToTheme, normalIconSize, registerIcon} from '@react-native-gtk/widgets/icons';
import type {ColorValue, ViewProps} from 'react-native';

/**
 * An icon's props, and a view's, such as `style`. With an
 * `accessibilityLabel`, it's an image to assistive technologies; without
 * one, it's decoration, and what's around it describes it.
 */
export type IconProps<State extends string = string> = Omit<ViewProps, 'children'> & {
  /**
   * Its width and height. Without one, the theme's normal icon size, as a
   * GTK image's: 16 in GTK's and libadwaita's themes.
   */
  size?: number;
  /** Its color. Without one, the text color around it, which follows the theme. */
  color?: ColorValue;
  /**
   * Which of its states it shows, the first without one. Each icon's type
   * lists its own, such as `StarIcon`'s `'outline'` and `'filled'`. It moves
   * between them as GNOME's icon animates it, if it does.
   */
  state?: State;
};

/**
 * An icon of the package's, which renders as a component, and which what
 * takes an icon, such as a tab's `tabBarIcon`, `StatusPage`'s `icon` or a
 * `Button`'s, takes as it is.
 *
 * @example
 * ```tsx
 * import {EditCopyIcon, StarIcon} from '@react-native-gtk/icons';
 *
 * <EditCopyIcon size={32} color="#1c71d8" />
 * <StarIcon state={favorite ? 'filled' : 'outline'} accessibilityLabel="Favorite" />
 * ```
 */
export type IconComponent<State extends string = string> = {
  (props: IconProps<State>): React.JSX.Element;
  /** Its name in the icon theme, once it's added there. */
  iconName: string;
  /**
   * Adds it to the app's icon theme, from memory, for what shows an icon by
   * its name: what takes an icon component calls it.
   */
  addToTheme: () => void;
};

export default function createIcon<State extends string>(
  name: string,
  resource: string,
  states: readonly State[],
): IconComponent<State> {
  const iconName = `${name}-symbolic`;
  let registered = false;
  function Icon({size = normalIconSize, color, state, style, ...props}: IconProps<State>) {
    if (!registered) {
      registered = true;
      registerIcon(iconName, resource);
    }
    return (
      <Svg
        {...props}
        icon={iconName}
        state={state != null ? Math.max(states.indexOf(state), 0) : 0}
        color={color}
        style={[{width: size, height: size}, style]}
      />
    );
  }
  Icon.iconName = iconName;
  Icon.addToTheme = () => addIconToTheme(iconName, resource);
  return Icon;
}
