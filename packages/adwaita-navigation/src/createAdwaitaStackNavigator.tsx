import {
  createNavigatorFactory,
  createScreenFactory,
  type NavigatorTypeBagBase,
  type ParamListBase,
  type StackActionHelpers,
  type StackNavigationState,
  StackRouter,
  type StackRouterOptions,
  type StaticConfig,
  type TypedNavigator,
  useNavigationBuilder,
} from '@react-navigation/native';

import AdwaitaStackView from './AdwaitaStackView';
import type {
  AdwaitaStackNavigationEventMap,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationProp,
  AdwaitaStackNavigatorProps,
} from './stackTypes';

// A stack navigator on libadwaita's navigation view, as native-stack's is on
// react-native-screens: React Navigation's stack router, whose routes are the
// view's pages.
function AdwaitaStackNavigator({
  id,
  initialRouteName,
  UNSTABLE_routeNamesChangeBehavior,
  children,
  layout,
  screenListeners,
  screenOptions,
  screenLayout,
  UNSTABLE_router,
}: AdwaitaStackNavigatorProps) {
  const {state, descriptors, navigation, render} = useNavigationBuilder<
    StackNavigationState<ParamListBase>,
    StackRouterOptions,
    StackActionHelpers<ParamListBase>,
    AdwaitaStackNavigationOptions,
    AdwaitaStackNavigationEventMap
  >(StackRouter, {
    id,
    initialRouteName,
    UNSTABLE_routeNamesChangeBehavior,
    children,
    layout,
    screenListeners,
    screenOptions,
    screenLayout,
    UNSTABLE_router,
  });

  return render(
    <AdwaitaStackView
      state={state}
      navigation={navigation}
      descriptors={descriptors}
    />,
  );
}

export type AdwaitaStackTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  ParamList: ParamList;
  NavigatorID: NavigatorID;
  State: StackNavigationState<ParamList>;
  ScreenOptions: AdwaitaStackNavigationOptions;
  EventMap: AdwaitaStackNavigationEventMap;
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaStackNavigationProp<
      ParamList,
      RouteName,
      NavigatorID
    >;
  };
  Navigator: typeof AdwaitaStackNavigator;
};

export function createAdwaitaStackNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaStackTypeBag<
    ParamList,
    NavigatorID
  >,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaStackNavigator)(config);
}

export const createAdwaitaStackScreen =
  createScreenFactory<AdwaitaStackTypeBag>();
