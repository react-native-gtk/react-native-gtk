import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  TabActionHelpers,
  TabRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

import type {AdwaitaSidebarNavigationState} from './AdwaitaSidebarRouter';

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
  // What the screen's header bar shows in place of its title, and at its
  // start and end.
  headerTitle?: () => ReactNode;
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
  AdwaitaSidebarNavigationState<ParamList>,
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

// What the navigator's sidebarContent renders with: the navigator's state,
// and whether the split view shows one page at a time, the sidebar or the
// screen, as narrow windows do.
export type AdwaitaSidebarContentProps = {
  state: AdwaitaSidebarNavigationState;
  navigation: AdwaitaSidebarNavigationHelpers;
  descriptors: AdwaitaSidebarDescriptorMap;
  collapsed: boolean;
};

// What the navigator shows in its sidebar, and how wide it is.
export type AdwaitaSidebarViewProps = {
  // The sidebar's header bar: its title, and what it shows at its start and
  // end, such as the app's main menu.
  sidebarTitle: string;
  sidebarHeaderLeft?: () => ReactNode;
  sidebarHeaderRight?: () => ReactNode;
  // What the sidebar shows below its header bar, in place of a row for each
  // screen, such as a list of chats: it navigates to the screens itself.
  sidebarContent?: (props: AdwaitaSidebarContentProps) => ReactNode;
  // The sidebar's width beside the screen, as NavigationSplitView's.
  minSidebarWidth?: number;
  maxSidebarWidth?: number;
  sidebarWidthFraction?: number;
  // The window's width, in sp, below which the split view collapses. 400 by
  // default, as libadwaita's documentation collapses it.
  collapsedWidth?: number;
};

export type AdwaitaSidebarNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  AdwaitaSidebarNavigationState,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationEventMap,
  AdwaitaSidebarNavigationProp<ParamListBase>
> &
  TabRouterOptions &
  AdwaitaSidebarViewProps;

export type AdwaitaSidebarDescriptor = Descriptor<
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaSidebarDescriptorMap = Record<string, AdwaitaSidebarDescriptor>;
