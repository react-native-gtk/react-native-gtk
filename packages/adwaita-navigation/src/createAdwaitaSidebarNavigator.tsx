import {
  createNavigatorFactory,
  createScreenFactory,
  type NavigatorTypeBagBase,
  type ParamListBase,
  type StaticConfig,
  type TabActionHelpers,
  type TabRouterOptions,
  type TypedNavigator,
  useNavigationBuilder,
} from '@react-navigation/native';

import {AdwaitaSidebarRouter, type AdwaitaSidebarNavigationState} from './AdwaitaSidebarRouter';
import AdwaitaSidebarView from './AdwaitaSidebarView';
import type {
  AdwaitaSidebarNavigationEventMap,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationProp,
  AdwaitaSidebarNavigatorProps,
} from './sidebarTypes';

// A sidebar navigator on libadwaita's split view and view switcher sidebar,
// as drawer's is on its drawer: React Navigation's tab router, whose routes
// are the view stack's pages, which the sidebar switches, and whose state
// says which of the two the split view shows while collapsed.
function AdwaitaSidebarNavigator({
  id,
  initialRouteName,
  backBehavior,
  UNSTABLE_routeNamesChangeBehavior,
  children,
  layout,
  screenListeners,
  screenOptions,
  screenLayout,
  UNSTABLE_router,
  ...viewProps
}: AdwaitaSidebarNavigatorProps) {
  const {state, descriptors, navigation, render} = useNavigationBuilder<
    AdwaitaSidebarNavigationState,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    AdwaitaSidebarNavigationOptions,
    AdwaitaSidebarNavigationEventMap
  >(AdwaitaSidebarRouter, {
    id,
    initialRouteName,
    backBehavior,
    UNSTABLE_routeNamesChangeBehavior,
    children,
    layout,
    screenListeners,
    screenOptions,
    screenLayout,
    UNSTABLE_router,
  });

  return render(
    <AdwaitaSidebarView
      state={state}
      navigation={navigation}
      descriptors={descriptors}
      {...viewProps}
    />,
  );
}

/**
 * The types of the sidebar navigator, for React Navigation's static
 * configuration and its typed `navigation`.
 */
export type AdwaitaSidebarTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  /** The params of each of its routes, by the route's name. */
  ParamList: ParamList;
  /** The navigator's `id`, if it has one. */
  NavigatorID: NavigatorID;
  /** The navigator's state. */
  State: AdwaitaSidebarNavigationState<ParamList>;
  /** Its screens' options. */
  ScreenOptions: AdwaitaSidebarNavigationOptions;
  /** Its events. */
  EventMap: AdwaitaSidebarNavigationEventMap;
  /** Each route's `navigation`, by the route's name. */
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaSidebarNavigationProp<ParamList, RouteName, NavigatorID>;
  };
  /** The navigator's component. */
  Navigator: typeof AdwaitaSidebarNavigator;
};

/**
 * A sidebar navigator on libadwaita's split view, as GNOME's apps with a
 * sidebar have: React Navigation's tab router, whose routes are a view stack's
 * pages, beside a sidebar that lists them. On windows narrower than its
 * `collapsedWidth`, the window shows the sidebar as boxed lists, then the
 * screen the user picks there, whose header bar has a back button to the
 * sidebar. A pick the user makes is a `sidebarItemPress`, which the screen's
 * listeners can prevent, as with `drawer`'s `drawerItemPress`. With
 * `sidebarContent`, the sidebar shows what the app renders instead, such as
 * [a list of chats](/guides/navigation/#a-sidebar-of-the-apps-own).
 *
 * @param config A static configuration of its screens, as React Navigation's
 * `createStaticNavigation` takes, rather than its `Navigator` and `Screen`
 * components.
 * @param ParamList The params of each of its routes, by the route's name.
 * @param NavigatorID The navigator's `id`, if it has one.
 * @param TypeBag Its types, {@link AdwaitaSidebarTypeBag} unless given.
 * @param Config The type of its static configuration.
 * @returns Its `Navigator` and `Screen` components.
 * @example
 * ```tsx
 * const Sidebar = createAdwaitaSidebarNavigator<ParamList>();
 *
 * <Sidebar.Navigator sidebarTitle="Music" sidebarHeaderRight={() => <MainMenu />}>
 *   <Sidebar.Screen
 *     name="Albums"
 *     component={AlbumsScreen}
 *     options={{sidebarIcon: MusicNoteIcon}}
 *   />
 *   <Sidebar.Screen
 *     name="Playlists"
 *     component={PlaylistsScreen}
 *     options={{sidebarIcon: MusicPlaylistIcon, sidebarBadge: 2}}
 *   />
 * </Sidebar.Navigator>
 * ```
 */
export function createAdwaitaSidebarNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaSidebarTypeBag<ParamList, NavigatorID>,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaSidebarNavigator)(config);
}

/**
 * Makes a screen of a sidebar navigator's static configuration, with
 * its options and listeners typed as the navigator's.
 */
export const createAdwaitaSidebarScreen = createScreenFactory<AdwaitaSidebarTypeBag>();
