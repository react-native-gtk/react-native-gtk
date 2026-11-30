import {Svg} from '@react-native-gtk/gtk/components';
import {addIconToTheme, normalIconSize, registerIcon} from '@react-native-gtk/gtk/svg-icons';
import type {ColorValue, ViewProps} from 'react-native';

export type IconProps<State extends string = string> = Omit<ViewProps, 'children'> & {
  // Its width and height, by default the theme's normal icon size, as a
  // GtkImage's: 16 in GTK's and libadwaita's themes.
  size?: number;
  // Its color; the text color around it, which follows the theme, without one.
  color?: ColorValue;
  // Which of its states it shows, the first by default. It moves between them
  // as GNOME's icon animates it, if it does.
  state?: State;
};

export type IconComponent<State extends string = string> = {
  (props: IconProps<State>): React.JSX.Element;
  // For what takes an icon by its name, such as a tab's `tabBarIcon`.
  iconName: string;
  addToTheme: () => void;
};

export default function createIcon<State extends string>(
  name: string,
  resource: string,
  states: readonly State[],
): IconComponent<State> {
  let registered = false;
  function Icon({size = normalIconSize, color, state, style, ...props}: IconProps<State>) {
    if (!registered) {
      registered = true;
      registerIcon(name, resource);
    }
    return (
      <Svg
        {...props}
        icon={name}
        state={state != null ? Math.max(states.indexOf(state), 0) : 0}
        color={color}
        style={[{width: size, height: size}, style]}
      />
    );
  }
  Icon.iconName = name;
  Icon.addToTheme = () => addIconToTheme(name, resource);
  return Icon;
}
