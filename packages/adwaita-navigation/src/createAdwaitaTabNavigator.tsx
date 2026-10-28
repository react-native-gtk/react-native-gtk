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

  return render(
    <AdwaitaTabView
      state={state}
      navigation={navigation}
      descriptors={descriptors}
    />,
  );
}

export type AdwaitaTabTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  ParamList: ParamList;
  NavigatorID: NavigatorID;
  State: TabNavigationState<ParamList>;
  ScreenOptions: AdwaitaTabNavigationOptions;
  EventMap: AdwaitaTabNavigationEventMap;
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaTabNavigationProp<
      ParamList,
      RouteName,
      NavigatorID
    >;
  };
  Navigator: typeof AdwaitaTabNavigator;
};

export function createAdwaitaTabNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaTabTypeBag<
    ParamList,
    NavigatorID
  >,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaTabNavigator)(config);
}

export const createAdwaitaTabScreen = createScreenFactory<AdwaitaTabTypeBag>();
