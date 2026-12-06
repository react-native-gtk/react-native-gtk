import type {ViewProps} from 'react-native';

import {flattenMenu, type MenuSection} from '../menu/Menu';
import GtkMenuButton from './MenuButtonNativeComponent';

/** {@link MenuButton}'s props. */
export type MenuButtonProps = Omit<ViewProps, 'children'> & {
  /** Its label. Without it and an icon, it shows GTK's arrow. */
  title?: string;
  /** An icon of `@react-native-gtk/icons`, such as `icon={OpenMenuIcon}`. */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /**
   * Whether it's the window's main menu, which F10 opens, as GNOME's apps
   * have it at the end of the header bar.
   */
  primary?: boolean;
  /** Whether a person can't open it, which dims it. */
  disabled?: boolean;
  /** The menu's sections, in order. */
  menu: MenuSection[];
};

/**
 * A button that opens a menu, GTK's `GtkMenuButton`, with GTK's popover
 * menu, as GNOME's apps have them. A window's main menu, at the end of its
 * header bar, is `primary`, with GNOME's `OpenMenuIcon`.
 *
 * @example
 * ```tsx
 * <MenuButton
 *   primary
 *   icon={OpenMenuIcon}
 *   accessibilityLabel="Main Menu"
 *   menu={[
 *     [
 *       {label: 'Preferences', shortcut: '<Control>comma', onSelect: openPreferences},
 *       {label: 'About Music', onSelect: openAbout},
 *     ],
 *     [{label: 'Show Lyrics', checked: showLyrics, onSelect: toggleLyrics}],
 *   ]}
 * />
 * ```
 */
export function MenuButton({icon, iconName, menu, ...props}: MenuButtonProps) {
  icon?.addToTheme();
  const {items, handlers} = flattenMenu(menu);
  return (
    <GtkMenuButton
      {...props}
      iconName={icon?.iconName ?? iconName}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}
    />
  );
}
