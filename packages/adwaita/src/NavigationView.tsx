import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import NavigationViewNativeComponent, {type NativeProps} from './NavigationViewNativeComponent';

/** {@link NavigationView}'s props. */
export type NavigationViewProps = NativeProps & {
  /**
   * Its pages: {@link NavigationPage}s, each with a `key`, from the first to
   * the one it shows.
   */
  children?: ReactNode;
};

/**
 * A stack of pages, libadwaita's `AdwNavigationView`, which shows the last.
 * A page added at the end slides in over the one before, and pages removed
 * from the end slide out; any other change shows at once. The user pops a
 * page with its header bar's back button, a swipe, Escape, Alt+Left or the
 * mouse's back button: the page calls its `onPopped`, and the app stops
 * rendering it. It fills its parent unless its style says otherwise.
 *
 * The stack navigator, of `@react-native-gtk/adwaita-navigation`, and the
 * router's `Stack` are this view, with React Navigation's API.
 *
 * @example
 * ```tsx
 * <NavigationView>
 *   <NavigationPage key="notes" title="Notes">
 *     <ToolbarView topBar={<HeaderBar />}>
 *       <NoteList onOpen={setOpened} />
 *     </ToolbarView>
 *   </NavigationPage>
 *   {opened != null && (
 *     <NavigationPage key={opened.id} title={opened.title} onPopped={() => setOpened(null)}>
 *       <ToolbarView topBar={<HeaderBar />}>
 *         <Note note={opened} />
 *       </ToolbarView>
 *     </NavigationPage>
 *   )}
 * </NavigationView>
 * ```
 */
export default function NavigationView({style, ...props}: NavigationViewProps) {
  return <NavigationViewNativeComponent {...props} style={[styles.navigationView, style]} />;
}

const styles = StyleSheet.create({
  navigationView: {flex: 1},
});
