import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import ViewSwitcherSidebarNativeComponent, {
  type NativeProps,
} from './ViewSwitcherSidebarNativeComponent';

export type ViewSwitcherSidebarProps = NativeProps & {
  // What it shows above its rows, such as a search entry, and below them,
  // such as a button that adds a page. A fragment holds more than one, top to
  // bottom.
  prefix?: ReactNode;
  suffix?: ReactNode;
};

// An AdwViewSwitcherSidebar: the pages of the view stack its stack names by
// its nativeID, as a sidebar's rows, with their icons, titles and badges,
// in the sections the pages start, with what it shows above and below them.
// It fills its parent unless its style says otherwise, and scrolls its rows.
export default function ViewSwitcherSidebar({
  prefix,
  suffix,
  style,
  ...props
}: ViewSwitcherSidebarProps) {
  return (
    <ViewSwitcherSidebarNativeComponent {...props} style={[styles.sidebar, style]}>
      {prefix != null && (
        <Slot key="prefix" name="prefix">
          {prefix}
        </Slot>
      )}
      {suffix != null && (
        <Slot key="suffix" name="suffix">
          {suffix}
        </Slot>
      )}
    </ViewSwitcherSidebarNativeComponent>
  );
}

const styles = StyleSheet.create({
  sidebar: {flex: 1},
});
