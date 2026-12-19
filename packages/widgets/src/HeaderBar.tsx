import {useWindowState} from '@react-native-gtk/gtk';
import {Slot, Slots} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useContext, useEffect} from 'react';
import {RootTagContext} from 'react-native';

import {InDialogContext} from './DialogContext';
import HeaderBarNativeComponent, {type NativeProps} from './HeaderBarNativeComponent';

// What a development build reports of a header bar under the window's own
// title bar, which shows two: as an error, as React reports a list without
// keys, so that LogBox shows it, which it doesn't for a warning.
const TITLE_BAR_ERROR =
  'This window shows its title bar and a HeaderBar, so it has two. Set "titleBar": false ' +
  'under "gtk.window" in app.json, or pass titleBar: false to AppWindow.open.';

// The windows, by their root tags, it has been reported in: once each, as
// React reports a component's list without keys once.
const reportedWindows = new Set<number>();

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
 * {@link ToolbarView}'s `topBar`, in a window without a title bar of its own
 * (`app.json`'s `gtk.window.titleBar`), which a development build reports
 * otherwise, or in a {@link Dialog}.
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
  const {titleBar} = useWindowState();
  const inDialog = useContext(InDialogContext);
  const rootTag = useContext(RootTagContext) as unknown as number;
  const twoBars = __DEV__ && titleBar && !inDialog;
  useEffect(() => {
    if (twoBars && !reportedWindows.has(rootTag)) {
      reportedWindows.add(rootTag);
      console.error(TITLE_BAR_ERROR);
    }
  }, [twoBars, rootTag]);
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
