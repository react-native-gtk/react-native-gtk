import {
  createAdwaitaSidebarNavigator,
  createAdwaitaStackNavigator,
  createAdwaitaTabNavigator,
} from '@react-native-gtk/adwaita-navigation';

import {withLayoutContext} from './layout';

/**
 * A stack of pages, for a `_layout` file: libadwaita's navigation view, with a
 * header bar on each page and a back button, whose screens are the files
 * around it. It takes the [stack navigator's](/api/navigation/stack/) props, and
 * its screens its options.
 *
 * @example
 * ```tsx
 * // app/_layout.tsx
 * export default function RootLayout() {
 *   return (
 *     <Stack>
 *       <Stack.Screen name="index" options={{title: 'Notes'}} />
 *       <Stack.Screen name="notes/[id]" options={{title: 'Note'}} />
 *     </Stack>
 *   );
 * }
 * ```
 */
export const Stack = withLayoutContext(createAdwaitaStackNavigator());

/**
 * Tabs, for a `_layout` file: libadwaita's view switcher, in the header bar,
 * or at the bottom of a narrow window, whose screens are the files around it.
 * It takes the [tab navigator's](/api/navigation/tab/) props, and its screens
 * its options. It lists every screen but `+not-found`, and one with
 * `tabBarHidden` only while it's in focus.
 *
 * @example
 * ```tsx
 * // app/(tabs)/_layout.tsx
 * export default function TabsLayout() {
 *   return (
 *     <Tabs>
 *       <Tabs.Screen name="index" options={{title: 'Notes', tabBarIcon: NotepadIcon}} />
 *       <Tabs.Screen name="settings" options={{title: 'Settings', tabBarIcon: SettingsIcon}} />
 *     </Tabs>
 *   );
 * }
 * ```
 */
export const Tabs = withLayoutContext(createAdwaitaTabNavigator(), {tabBarHidden: true});

/**
 * A sidebar beside the screen in focus, for a `_layout` file: libadwaita's
 * split view, which collapses to a stack on a narrow window, whose screens
 * are the files around it. It takes the [sidebar navigator's](/api/navigation/sidebar/)
 * props, and its screens its options. It lists every screen but
 * `+not-found`, and one with `sidebarHidden` only while it's in focus, unless
 * `sidebarContent` gives a sidebar of the app's own.
 *
 * @example
 * ```tsx
 * // app/_layout.tsx
 * export default function RootLayout() {
 *   return (
 *     <Sidebar sidebarTitle="Notes">
 *       <Sidebar.Screen name="index" options={{title: 'All Notes'}} />
 *       <Sidebar.Screen name="starred" options={{title: 'Starred'}} />
 *     </Sidebar>
 *   );
 * }
 * ```
 */
export const Sidebar = withLayoutContext(createAdwaitaSidebarNavigator(), {sidebarHidden: true});
