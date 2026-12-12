import {type ReactNode, useMemo, useRef} from 'react';
import type {ViewProps} from 'react-native';

import {flattenMenu, type MenuSection} from '../menu/Menu';
import {PopoverContent} from '../popover/PopoverContent';
import GtkMenuButton, {Commands} from './MenuButtonNativeComponent';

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
  menu?: MenuSection[];
  /**
   * Or what its popover shows, in place of a menu, which closes on Escape
   * or a press outside it, and with {@link usePopover}'s `close()`. It stays
   * mounted while closed, keeping its state.
   */
  popover?: ReactNode;
};

/**
 * A button that opens a menu, GTK's `GtkMenuButton`, with GTK's popover
 * menu, as GNOME's apps have them, or a popover of its own. A window's main
 * menu, at the end of its header bar, is `primary`, with GNOME's
 * `OpenMenuIcon`.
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
 *
 * @example
 * ```tsx
 * <MenuButton
 *   icon={SpeakerMaxIcon}
 *   accessibilityLabel="Volume"
 *   popover={<VolumeControls volume={volume} onVolumeChange={setVolume} />}
 * />
 * ```
 */
export function MenuButton({icon, iconName, menu = [], popover, ...props}: MenuButtonProps) {
  icon?.addToTheme();
  const ref = useRef<React.ComponentRef<typeof GtkMenuButton>>(null);
  const handle = useMemo(
    () => ({
      close: () => {
        if (ref.current != null) {
          Commands.closePopover(ref.current);
        }
      },
    }),
    [],
  );
  const {items, handlers} = flattenMenu(popover != null ? [] : menu);
  return (
    <GtkMenuButton
      {...props}
      ref={ref}
      iconName={icon?.iconName ?? iconName}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}>
      {popover != null && <PopoverContent handle={handle}>{popover}</PopoverContent>}
    </GtkMenuButton>
  );
}
