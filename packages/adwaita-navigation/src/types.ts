import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  StackActionHelpers,
  StackNavigationState,
  StackRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

// The stack navigator's events: none of its own, but React Navigation's.
export type AdwaitaStackNavigationEventMap = {};

export type AdwaitaStackNavigationOptions = {
  // The page's title, which its header bar shows, and its back button's
  // menu names it by. The route's name without it.
  title?: string;
  // Whether the screen is shown below a header bar, in a toolbar view, as
  // GNOME's pages are. True by default; without one, the screen shows its
  // own.
  headerShown?: boolean;
  // What the header bar shows at its start, after the back button, and at
  // its end.
  headerLeft?: (props: AdwaitaStackHeaderItemProps) => ReactNode;
  headerRight?: (props: AdwaitaStackHeaderItemProps) => ReactNode;
  // Whether the user can go back from the screen: with the header bar's back
  // button, a swipe, Escape, Alt+Left or the mouse's back button. True by
  // default, but while usePreventRemove prevents it.
  gestureEnabled?: boolean;
};

export type AdwaitaStackHeaderItemProps = {
  // Whether there is a screen to go back to.
  canGoBack: boolean;
};

export type AdwaitaStackNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  StackNavigationState<ParamList>,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationEventMap
> &
  StackActionHelpers<ParamList>;

export type AdwaitaStackScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  navigation: AdwaitaStackNavigationProp<ParamList, RouteName, NavigatorID>;
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaStackNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaStackNavigationEventMap
>;

export type AdwaitaStackNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  StackNavigationState<ParamListBase>,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationEventMap,
  AdwaitaStackNavigationProp<ParamListBase>
> &
  StackRouterOptions;

export type AdwaitaStackDescriptor = Descriptor<
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaStackDescriptorMap = Record<string, AdwaitaStackDescriptor>;
