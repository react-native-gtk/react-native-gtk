import {Slot, Slots} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';

import HeaderBarNativeComponent, {type NativeProps} from './HeaderBarNativeComponent';

/** {@link HeaderBar}'s props. */
export type HeaderBarProps = NativeProps & {
  /**
   * What it shows at its start, after the window's buttons there, such as a
   * button that opens a sidebar. A fragment holds more than one, start to
   * end, which libadwaita spaces.
   */
  start?: ReactNode;
  /**
   * What it shows at its end, before the window's buttons there, such as a
   * menu button.
   */
  end?: ReactNode;
  /**
   * What it shows in place of the title, such as a {@link ViewSwitcher}, or a
   * chat's name and picture.
   */
  titleWidget?: ReactNode;
};

/**
 * The bar at the top of a GNOME app's window, libadwaita's `AdwHeaderBar`:
 * the window's title, or its own, and the window's buttons, with what the
 * app shows at its start and end, centered down. It's as tall as libadwaita
 * makes it where it is, or as what it shows needs. Put it in a
 * {@link ToolbarView}'s `topBar`.
 *
 * @example
 * ```tsx
 * <ToolbarView
 *   topBar={
 *     <HeaderBar
 *       title="Notes"
 *       start={<Button icon={PlusIcon} accessibilityLabel="New Note" />}
 *       end={<MenuButton primary icon={OpenMenuIcon} accessibilityLabel="Main Menu" menu={menu} />}
 *     />
 *   }>
 *   <NoteList />
 * </ToolbarView>
 * ```
 */
export default function HeaderBar({start, end, titleWidget, ...props}: HeaderBarProps) {
  return (
    <HeaderBarNativeComponent {...props}>
      <Slots key="start" name="start">
        {start}
      </Slots>
      <Slots key="end" name="end">
        {end}
      </Slots>
      {titleWidget != null && (
        <Slot key="title" name="title">
          {titleWidget}
        </Slot>
      )}
    </HeaderBarNativeComponent>
  );
}
