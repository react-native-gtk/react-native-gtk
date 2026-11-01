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

export type AdwaitaSidebarNavigationEventMap = {
  // When the user picks the screen in the sidebar, before the navigator
  // shows it, which preventDefault stops.
  sidebarItemPress: {data: undefined; canPreventDefault: true};
};

export type AdwaitaSidebarNavigationOptions = {
  // The screen's title, which its header bar shows. The route's name
  // without it.
  title?: string;
  // What the screen's row in the sidebar shows: its label, the title
  // without it, the icon theme's icon with this name, and a number, such as
  // unread messages.
  sidebarLabel?: string;
  sidebarIconName?: string;
  // An icon of the icons package, rather than one the icon theme has.
  sidebarIcon?: {iconName: string; addToTheme: () => void};
  sidebarBadge?: number;
  // Whether the screen has no row while it isn't focused, for a screen only
  // navigating leads to.
  sidebarHidden?: boolean;
  // Whether the screen's row starts a section of the sidebar, and the
  // section's title, if any.
  sidebarStartsSection?: boolean;
  sidebarSectionTitle?: string;
  // Whether the screen is shown below a header bar, in a toolbar view. True
  // by default.
  headerShown?: boolean;
  // What the screen's header bar shows at its start and end.
  headerLeft?: () => ReactNode;
  headerRight?: () => ReactNode;
  // Whether the screen renders only once it is first focused. True by
  // default.
  lazy?: boolean;
};

export type AdwaitaSidebarNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  TabNavigationState<ParamList>,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationEventMap
> &
  TabActionHelpers<ParamList>;

export type AdwaitaSidebarScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  navigation: AdwaitaSidebarNavigationProp<ParamList, RouteName, NavigatorID>;
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaSidebarNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaSidebarNavigationEventMap
>;

// What the navigator shows in the sidebar's header bar: its title, and
// what it shows at its start and end, such as the app's main menu.
export type AdwaitaSidebarHeaderProps = {
  sidebarTitle?: string;
  sidebarHeaderLeft?: () => ReactNode;
  sidebarHeaderRight?: () => ReactNode;
};

export type AdwaitaSidebarNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  TabNavigationState<ParamListBase>,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationEventMap,
  AdwaitaSidebarNavigationProp<ParamListBase>
> &
  TabRouterOptions &
  AdwaitaSidebarHeaderProps;

export type AdwaitaSidebarDescriptor = Descriptor<
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaSidebarDescriptorMap = Record<
  string,
  AdwaitaSidebarDescriptor
>;
