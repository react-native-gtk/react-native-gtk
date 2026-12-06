import {
  createNavigatorFactory,
  createScreenFactory,
  type NavigatorTypeBagBase,
  type ParamListBase,
  type StaticConfig,
  type TabActionHelpers,
  type TabNavigationState,
  TabRouter,
  type TabRouterOptions,
  type TypedNavigator,
  useNavigationBuilder,
} from '@react-navigation/native';

import AdwaitaTabView from './AdwaitaTabView';
import type {
  AdwaitaTabNavigationEventMap,
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationProp,
  AdwaitaTabNavigatorProps,
} from './tabTypes';

// A tab navigator on libadwaita's view stack and switchers, as bottom-tabs'
// is on its tab bar: React Navigation's tab router, whose routes are the
// view stack's pages.
function AdwaitaTabNavigator({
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
}: AdwaitaTabNavigatorProps) {
  const {state, descriptors, navigation, render} = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    AdwaitaTabNavigationOptions,
    AdwaitaTabNavigationEventMap
  >(TabRouter, {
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

  return render(<AdwaitaTabView state={state} navigation={navigation} descriptors={descriptors} />);
}

/**
 * The types of the tab navigator, for React Navigation's static
 * configuration and its typed `navigation`.
 */
export type AdwaitaTabTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  /** The params of each of its routes, by the route's name. */
  ParamList: ParamList;
  /** The navigator's `id`, if it has one. */
  NavigatorID: NavigatorID;
  /** The navigator's state. */
  State: TabNavigationState<ParamList>;
  /** Its screens' options. */
  ScreenOptions: AdwaitaTabNavigationOptions;
  /** Its events. */
  EventMap: AdwaitaTabNavigationEventMap;
  /** Each route's `navigation`, by the route's name. */
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaTabNavigationProp<ParamList, RouteName, NavigatorID>;
  };
  /** The navigator's component. */
  Navigator: typeof AdwaitaTabNavigator;
};

/**
 * A tab navigator on libadwaita's view stack: React Navigation's tab router,
 * whose routes are the view stack's pages, below a header bar whose view
 * switcher shows the tabs. On windows narrower than 550sp, libadwaita's
 * breakpoint for them, the header bar shows the focused screen's title, and
 * a view switcher bar the tabs below the screens, as GNOME's apps do. A
 * switch the user makes is a `tabPress`, which the screen's listeners can
 * prevent, as with `bottom-tabs`.
 *
 * @param config A static configuration of its screens, as React Navigation's
 * `createStaticNavigation` takes, rather than its `Navigator` and `Screen`
 * components.
 * @param ParamList The params of each of its routes, by the route's name.
 * @param NavigatorID The navigator's `id`, if it has one.
 * @param TypeBag Its types, {@link AdwaitaTabTypeBag} unless given.
 * @param Config The type of its static configuration.
 * @returns Its `Navigator` and `Screen` components.
 * @example
 * ```tsx
 * const Tab = createAdwaitaTabNavigator<ParamList>();
 *
 * <Tab.Navigator>
 *   <Tab.Screen
 *     name="Recipes"
 *     component={RecipesScreen}
 *     options={{tabBarIcon: CutleryIcon}}
 *   />
 *   <Tab.Screen
 *     name="Shopping"
 *     component={ShoppingScreen}
 *     options={{tabBarIcon: ShoppingCartIcon, tabBarBadge: 3}}
 *   />
 * </Tab.Navigator>
 * ```
 */
export function createAdwaitaTabNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaTabTypeBag<ParamList, NavigatorID>,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaTabNavigator)(config);
}

/**
 * Makes a screen of a tab navigator's static configuration, with
 * its options and listeners typed as the navigator's.
 */
export const createAdwaitaTabScreen = createScreenFactory<AdwaitaTabTypeBag>();
