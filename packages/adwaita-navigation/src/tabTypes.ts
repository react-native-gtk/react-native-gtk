import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  TabActionHelpers,
  TabNavigationState,
  TabRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

export type AdwaitaTabNavigationEventMap = {
  // When the user switches to the screen's tab, before the navigator does,
  // which preventDefault stops.
  tabPress: {data: undefined; canPreventDefault: true};
};

export type AdwaitaTabNavigationOptions = {
  // The screen's title, which the header bar shows while the window is too
  // narrow for its tabs there. The route's name without it.
  title?: string;
  // What the screen's tab shows: its label, the title without it, the icon
  // theme's icon with this name, and a number, such as unread messages.
  tabBarLabel?: string;
  tabBarIconName?: string;
  // An icon of the icons package, rather than one the icon theme has.
  tabBarIcon?: {iconName: string; addToTheme: () => void};
  tabBarBadge?: number;
  // Whether the screen has no tab while it isn't focused, for a screen only
  // navigating leads to.
  tabBarHidden?: boolean;
  // Whether the screens are shown below a header bar, in a toolbar view,
  // with the tabs in it on wide windows, as the focused screen says. True
  // by default; without one, the tabs are below the screens.
  headerShown?: boolean;
  // What the header bar shows at its start and end while the screen is
  // focused.
  headerLeft?: () => ReactNode;
  headerRight?: () => ReactNode;
  // Whether the screen renders only once it is first focused. True by
  // default.
  lazy?: boolean;
};

export type AdwaitaTabNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  TabNavigationState<ParamList>,
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationEventMap
> &
  TabActionHelpers<ParamList>;

export type AdwaitaTabScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  navigation: AdwaitaTabNavigationProp<ParamList, RouteName, NavigatorID>;
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaTabNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaTabNavigationEventMap
>;

export type AdwaitaTabNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  TabNavigationState<ParamListBase>,
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationEventMap,
  AdwaitaTabNavigationProp<ParamListBase>
> &
  TabRouterOptions;

export type AdwaitaTabDescriptor = Descriptor<
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaTabDescriptorMap = Record<string, AdwaitaTabDescriptor>;
