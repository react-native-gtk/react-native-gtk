import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import HeaderBarNativeComponent, {type NativeProps} from './HeaderBarNativeComponent';

export type HeaderBarProps = NativeProps & {
  // What the header bar shows at its start, after the window's buttons
  // there, such as a button that opens a sidebar. A fragment holds more than
  // one, start to end.
  start?: ReactNode;
  // What it shows at its end, before the window's buttons there, such as a
  // menu button.
  end?: ReactNode;
  // What it shows in place of the title, such as a ViewSwitcher, or a chat's
  // name and picture.
  titleWidget?: ReactNode;
};

// An AdwHeaderBar: the window's title, or its own, and the window's buttons,
// with what the app shows at its start and end, which it centers
// vertically. It is as tall as libadwaita makes it where it is, or as what
// it shows there needs: GTK sizes it.
export default function HeaderBar({start, end, titleWidget, ...props}: HeaderBarProps) {
  return (
    <HeaderBarNativeComponent {...props}>
      {start != null && (
        <Slot key="start" name="start" style={styles.side}>
          {start}
        </Slot>
      )}
      {end != null && (
        <Slot key="end" name="end" style={styles.side}>
          {end}
        </Slot>
      )}
      {titleWidget != null && (
        <Slot key="title" name="title">
          {titleWidget}
        </Slot>
      )}
    </HeaderBarNativeComponent>
  );
}

const styles = StyleSheet.create({
  // Spaced as libadwaita spaces a header bar's widgets.
  side: {flexDirection: 'row', alignItems: 'center', gap: 6},
});
