import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import ViewSwitcherSidebarNativeComponent, {
  type NativeProps,
} from './ViewSwitcherSidebarNativeComponent';

/** {@link ViewSwitcherSidebar}'s props. */
export type ViewSwitcherSidebarProps = Omit<NativeProps, 'onActivated'> & {
  /**
   * Called when the user activates a page's row, which the view stack then
   * shows, even the page it shows already: for a collapsed split view to show
   * its content.
   */
  onActivated?: () => void;
  /**
   * What it shows above its rows, such as a search entry. A fragment holds
   * more than one, top to bottom.
   */
  prefix?: ReactNode;
  /**
   * What it shows below its rows, such as a button that adds a page. A
   * fragment holds more than one, top to bottom.
   */
  suffix?: ReactNode;
};

/**
 * A sidebar that switches a {@link ViewStack}'s pages, libadwaita's
 * `AdwViewSwitcherSidebar`: a row for each page, with its icon, title and
 * badge, in the sections the pages start, with what it shows above and
 * below them. It fills its parent unless its style says otherwise, and
 * scrolls its rows. Put it in a {@link NavigationSplitView}'s sidebar.
 *
 * @example
 * ```tsx
 * <NavigationSplitView collapsed={narrow} showContent={showContent}>
 *   <NavigationPage title="Music">
 *     <ToolbarView topBar={<HeaderBar />}>
 *       <ViewSwitcherSidebar stack="library" onActivated={() => setShowContent(true)} />
 *     </ToolbarView>
 *   </NavigationPage>
 *   <NavigationPage title="Library">
 *     <ViewStack nativeID="library">
 *       <ViewStackPage name="albums" title="Albums" icon={LibraryIcon}>
 *         <Albums />
 *       </ViewStackPage>
 *       <ViewStackPage name="artists" title="Artists" icon={MusicArtistIcon}>
 *         <Artists />
 *       </ViewStackPage>
 *     </ViewStack>
 *   </NavigationPage>
 * </NavigationSplitView>
 * ```
 */
export default function ViewSwitcherSidebar({
  prefix,
  suffix,
  onActivated,
  style,
  ...props
}: ViewSwitcherSidebarProps) {
  return (
    <ViewSwitcherSidebarNativeComponent
      {...props}
      onActivated={onActivated != null ? () => onActivated() : undefined}
      style={[styles.sidebar, style]}>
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
