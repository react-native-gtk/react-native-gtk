import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import HeaderBarEndNativeComponent from './HeaderBarEndNativeComponent';
import HeaderBarNativeComponent, {
  type NativeProps,
} from './HeaderBarNativeComponent';
import HeaderBarStartNativeComponent from './HeaderBarStartNativeComponent';

export type HeaderBarProps = NativeProps & {
  // What the header bar shows at its start, after the window's buttons
  // there, such as a button that opens a sidebar. A fragment holds more than
  // one, start to end.
  start?: ReactNode;
  // What it shows at its end, before the window's buttons there, such as a
  // menu button.
  end?: ReactNode;
  // What it shows in place of the title, such as a ViewSwitcher, which GTK
  // sizes.
  titleWidget?: ReactNode;
};

// An AdwHeaderBar: the window's title, or its own, and the window's buttons,
// with what the app shows at its start and end, which it centers
// vertically. It is as tall as libadwaita makes it where it is, or as what
// it shows there needs: GTK sizes it.
export default function HeaderBar({
  start,
  end,
  titleWidget,
  ...props
}: HeaderBarProps) {
  return (
    <HeaderBarNativeComponent {...props}>
      {start != null && (
        <HeaderBarStartNativeComponent style={styles.side}>
          {start}
        </HeaderBarStartNativeComponent>
      )}
      {end != null && (
        <HeaderBarEndNativeComponent style={styles.side}>
          {end}
        </HeaderBarEndNativeComponent>
      )}
      {titleWidget}
    </HeaderBarNativeComponent>
  );
}

const styles = StyleSheet.create({
  // Sized to what it holds, which the header bar's height does not change:
  // GTK places it. Spaced as libadwaita spaces a header bar's widgets.
  side: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
