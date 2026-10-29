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

import AdwaitaSidebarView from './AdwaitaSidebarView';
import type {
  AdwaitaSidebarNavigationEventMap,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationProp,
  AdwaitaSidebarNavigatorProps,
} from './sidebarTypes';

// A sidebar navigator on libadwaita's split view and view switcher sidebar,
// as drawer's is on its drawer: React Navigation's tab router, whose routes
// are the view stack's pages, which the sidebar switches.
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
  sidebarTitle,
  sidebarHeaderLeft,
  sidebarHeaderRight,
}: AdwaitaSidebarNavigatorProps) {
  const {state, descriptors, navigation, render} = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    AdwaitaSidebarNavigationOptions,
    AdwaitaSidebarNavigationEventMap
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

  return render(
    <AdwaitaSidebarView
      state={state}
      navigation={navigation}
      descriptors={descriptors}
      sidebarTitle={sidebarTitle}
      sidebarHeaderLeft={sidebarHeaderLeft}
      sidebarHeaderRight={sidebarHeaderRight}
    />,
  );
}

export type AdwaitaSidebarTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  ParamList: ParamList;
  NavigatorID: NavigatorID;
  State: TabNavigationState<ParamList>;
  ScreenOptions: AdwaitaSidebarNavigationOptions;
  EventMap: AdwaitaSidebarNavigationEventMap;
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaSidebarNavigationProp<
      ParamList,
      RouteName,
      NavigatorID
    >;
  };
  Navigator: typeof AdwaitaSidebarNavigator;
};

export function createAdwaitaSidebarNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaSidebarTypeBag<
    ParamList,
    NavigatorID
  >,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaSidebarNavigator)(config);
}

export const createAdwaitaSidebarScreen = createScreenFactory<AdwaitaSidebarTypeBag>();
