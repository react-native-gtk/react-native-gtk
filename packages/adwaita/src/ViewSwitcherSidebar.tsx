import {StyleSheet} from 'react-native';

import ViewSwitcherSidebarNativeComponent, {
  type NativeProps,
} from './ViewSwitcherSidebarNativeComponent';

export type ViewSwitcherSidebarProps = NativeProps;

// An AdwViewSwitcherSidebar: the pages of the view stack its stack names by
// its nativeID, as a sidebar's rows, with their icons, titles and badges,
// in the sections the pages start. It fills its parent unless its style says
// otherwise, and scrolls its rows.
export default function ViewSwitcherSidebar({
  style,
  ...props
}: ViewSwitcherSidebarProps) {
  return (
    <ViewSwitcherSidebarNativeComponent
      {...props}
      style={[styles.sidebar, style]}
    />
  );
}

const styles = StyleSheet.create({
  sidebar: {flex: 1},
});
